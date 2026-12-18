import base64
import hashlib
import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException

from app import storage
from app.config import settings
from app.storage_adapters import local
from app.schemas import CreateUploadRequest, E2EEUploadRequest
from app.shared.identifiers import default_short_url
from app.use_cases.internal import cleanup_expired_uploads_use_case
from app.use_cases.uploads import (
    create_client_side_e2ee_upload_use_case,
    create_local_poc_upload_use_case,
    create_upload_stub_use_case,
)


DELETE_TOKEN = "test-delete-token-0123456789abcdef"


def _delete_token_metadata(token: str = DELETE_TOKEN) -> dict:
    return {
        "delete_token_hash": hashlib.sha256(token.encode("utf-8")).hexdigest(),
        "delete_token_enc": {
            "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
            "ciphertext_b64": base64.b64encode(b"opaque-delete-token").decode("ascii"),
        },
    }


def _e2ee_request(delete_when_downloaded: bool = True, **overrides) -> E2EEUploadRequest:
    payload = {
        "retention_minutes": 60,
        "content_type": "application/octet-stream",
        "delete_when_downloaded": delete_when_downloaded,
        "kdf": {
            "salt_b64": "MDEyMzQ1Njc4OWFiY2RlZg==",
            "iterations": 210000,
        },
        "enc": {
            "nonce_b64": "MTIzNDU2Nzg5MDEy",
            "ciphertext_b64": "b3BhcXVlLWRhdGE=",
        },
        "file_name_enc": {
            "nonce_b64": "MjEwOTg3NjU0MzIx",
            "ciphertext_b64": "b3BhcXVlLW5hbWU=",
        },
    }
    if delete_when_downloaded:
        payload.update(_delete_token_metadata())
    payload.update(overrides)
    return E2EEUploadRequest.model_validate(payload)


def _cleanup_artifacts(upload_id: str) -> None:
    manifest_path = local.local_manifests_root() / f"{upload_id}.json"
    if not manifest_path.exists():
        return

    metadata = json.loads(manifest_path.read_text(encoding="utf-8"))

    if metadata.get("mode") == "e2ee-client":
        chunk_id = (metadata.get("enc") or {}).get("chunk_id")
        if chunk_id:
            chunk_path = local.local_chunks_root() / chunk_id
            if chunk_path.exists():
                chunk_path.unlink()
    else:
        for chunk_id in metadata.get("chunk_ids", []):
            chunk_path = local.local_chunks_root() / chunk_id
            if chunk_path.exists():
                chunk_path.unlink()

    manifest_path.unlink()


def test_create_upload_stub_returns_contract_shape():
    request = CreateUploadRequest(fileName="demo.txt", retentionMinutes=30, password="12345678")
    result = create_upload_stub_use_case(request)

    assert result.upload_id == "stub-upload-id"
    assert result.short_url.endswith("/d/stub-upload-id")
    assert result.chunk_strategy == "fixed-size"


def test_default_short_url_prefers_configured_frontend_base_url(monkeypatch):
    monkeypatch.setattr(settings, "frontend_base_url", "https://share.example.com/")
    assert default_short_url("abc123") == "https://share.example.com/d/abc123"

    monkeypatch.setattr(settings, "frontend_base_url", "")
    assert default_short_url("abc123", "http://192.168.31.62:5173/") == "http://192.168.31.62:5173/d/abc123"


def test_create_upload_stub_rejects_invalid_retention():
    original_env = settings.app_env
    settings.app_env = "prod"
    try:
        request = CreateUploadRequest(fileName="demo.txt", retentionMinutes=1, password="12345678")
        with pytest.raises(HTTPException) as exc:
            create_upload_stub_use_case(request)

        assert exc.value.status_code == 400
        assert exc.value.detail["error"]["code"] == "retention_invalid"
    finally:
        settings.app_env = original_env


def test_create_local_poc_upload_rejects_dangerous_extension():
    with pytest.raises(HTTPException) as exc:
        create_local_poc_upload_use_case(
            upload_file_bytes=b"echo hi",
            upload_file_content_type="text/plain",
            password="12345678",
            retention_minutes=30,
            delete_when_downloaded=False,
            file_name="script.ps1",
        )

    assert exc.value.status_code == 415
    assert exc.value.detail["error"]["code"] == "file_type_not_allowed"


def test_create_local_poc_upload_records_chunk_ids_for_cleanup():
    upload = create_local_poc_upload_use_case(
        upload_file_bytes=b"cleanup me",
        upload_file_content_type="text/plain",
        password="12345678",
        retention_minutes=30,
        delete_when_downloaded=False,
        file_name="cleanup.txt",
    )
    manifest_path = local.local_manifests_root() / f"{upload.upload_id}.json"

    try:
        metadata = json.loads(manifest_path.read_text(encoding="utf-8"))
        assert metadata["chunk_ids"]
        for chunk_id in metadata["chunk_ids"]:
            assert (local.local_chunks_root() / chunk_id).exists()
    finally:
        _cleanup_artifacts(upload.upload_id)


def test_cleanup_expired_uploads_deletes_v1_chunks():
    upload = create_local_poc_upload_use_case(
        upload_file_bytes=b"expired server-side payload",
        upload_file_content_type="text/plain",
        password="12345678",
        retention_minutes=30,
        delete_when_downloaded=False,
        file_name="expired.txt",
    )
    manifest_path = local.local_manifests_root() / f"{upload.upload_id}.json"

    try:
        metadata = json.loads(manifest_path.read_text(encoding="utf-8"))
        chunk_ids = metadata["chunk_ids"]
        assert chunk_ids

        metadata["expires_at"] = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
        manifest_path.write_text(json.dumps(metadata), encoding="utf-8")

        result = cleanup_expired_uploads_use_case()

        assert result["deleted"] >= 1
        assert not manifest_path.exists()
        for chunk_id in chunk_ids:
            assert not (local.local_chunks_root() / chunk_id).exists()
    finally:
        _cleanup_artifacts(upload.upload_id)


def test_create_local_poc_upload_deletes_chunks_when_manifest_write_fails(monkeypatch):
    written_chunk_ids: list[str] = []
    original_write_chunk = storage.write_chunk

    def tracking_write_chunk(chunk_id: str, data: bytes) -> None:
        written_chunk_ids.append(chunk_id)
        original_write_chunk(chunk_id, data)

    def failing_write_manifest(upload_id: str, metadata: dict) -> None:
        raise OSError("simulated manifest failure")

    monkeypatch.setattr(storage, "write_chunk", tracking_write_chunk)
    monkeypatch.setattr(storage, "write_manifest", failing_write_manifest)

    with pytest.raises(OSError):
        create_local_poc_upload_use_case(
            upload_file_bytes=b"payload that must not leak",
            upload_file_content_type="text/plain",
            password="12345678",
            retention_minutes=30,
            delete_when_downloaded=False,
            file_name="leak.txt",
        )

    assert written_chunk_ids
    for chunk_id in written_chunk_ids:
        assert not (local.local_chunks_root() / chunk_id).exists()


def test_create_client_side_e2ee_upload_creates_manifest_and_chunk():
    result = create_client_side_e2ee_upload_use_case(_e2ee_request())
    manifest_path = local.local_manifests_root() / f"{result.upload_id}.json"

    try:
        assert manifest_path.exists()
        metadata = json.loads(manifest_path.read_text(encoding="utf-8"))
        chunk_id = metadata["enc"]["chunk_id"]
        assert (local.local_chunks_root() / chunk_id).exists()
        assert metadata["delete_when_downloaded"] is True
    finally:
        _cleanup_artifacts(result.upload_id)


def test_create_client_side_e2ee_upload_stores_only_hashed_delete_token():
    result = create_client_side_e2ee_upload_use_case(_e2ee_request())
    manifest_path = local.local_manifests_root() / f"{result.upload_id}.json"

    try:
        metadata = json.loads(manifest_path.read_text(encoding="utf-8"))
        assert "delete_token" not in metadata
        assert metadata["delete_token_hash"] == hashlib.sha256(DELETE_TOKEN.encode("utf-8")).hexdigest()
        assert metadata["delete_token_enc"]["ciphertext_b64"]
    finally:
        _cleanup_artifacts(result.upload_id)


def test_create_client_side_e2ee_upload_requires_delete_token_metadata():
    request = _e2ee_request()
    request.delete_when_downloaded = True
    request.delete_token_hash = None
    request.delete_token_enc = None

    with pytest.raises(HTTPException) as exc:
        create_client_side_e2ee_upload_use_case(request)

    assert exc.value.status_code == 400
    assert exc.value.detail["error"]["code"] == "invalid_payload"
