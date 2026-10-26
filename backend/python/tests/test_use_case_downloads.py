import base64
import hashlib
import json
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import HTTPException

from app.schemas import E2EEUploadRequest
from app.use_cases.downloads import (
    complete_client_side_e2ee_download_use_case,
    download_client_side_e2ee_use_case,
    download_use_case,
)
from app.use_cases.uploads import (
    create_client_side_e2ee_upload_use_case,
    create_local_poc_upload_use_case,
)


TMP_ROOT = Path(__file__).resolve().parents[2] / "tmp"
MANIFESTS_ROOT = TMP_ROOT / "manifests"
CHUNKS_ROOT = TMP_ROOT / "chunks"

DELETE_TOKEN = "test-delete-token-0123456789abcdef"


def _load_metadata(upload_id: str) -> dict:
    manifest_path = MANIFESTS_ROOT / f"{upload_id}.json"
    return json.loads(manifest_path.read_text(encoding="utf-8"))


def _cleanup_server_upload(upload_id: str) -> None:
    manifest_path = MANIFESTS_ROOT / f"{upload_id}.json"
    if not manifest_path.exists():
        return

    metadata = json.loads(manifest_path.read_text(encoding="utf-8"))
    salt = base64.b64decode(metadata["salt"].encode("ascii"))
    key = hashlib.pbkdf2_hmac("sha256", "12345678".encode("utf-8"), salt, metadata["iter"], dklen=32)

    nonce = base64.b64decode(metadata["files"][0].encode("ascii"))[:12]
    ciphertext = base64.b64decode(metadata["files"][0].encode("ascii"))[12:]
    chunk_ids = json.loads(AESGCM(key).decrypt(nonce, ciphertext, None).decode("utf-8"))
    for chunk_id in chunk_ids:
        chunk_path = CHUNKS_ROOT / chunk_id
        if chunk_path.exists():
            chunk_path.unlink()

    manifest_path.unlink()


def _cleanup_client_upload(upload_id: str) -> None:
    manifest_path = MANIFESTS_ROOT / f"{upload_id}.json"
    if manifest_path.exists():
        metadata = json.loads(manifest_path.read_text(encoding="utf-8"))
        chunk_id = (metadata.get("enc") or {}).get("chunk_id")
        if chunk_id:
            chunk_path = CHUNKS_ROOT / chunk_id
            if chunk_path.exists():
                chunk_path.unlink()
        manifest_path.unlink()


def _e2ee_request(delete_when_downloaded: bool = True) -> E2EEUploadRequest:
    payload = {
        "retention_minutes": 60,
        "content_type": "application/octet-stream",
        "delete_when_downloaded": delete_when_downloaded,
        "kdf": {"salt_b64": "MDEyMzQ1Njc4OWFiY2RlZg==", "iterations": 210000},
        "enc": {"nonce_b64": "MTIzNDU2Nzg5MDEy", "ciphertext_b64": "Y2lwaGVydGV4dA=="},
        "file_name_enc": {"nonce_b64": "MjEwOTg3NjU0MzIx", "ciphertext_b64": "bmFtZQ=="},
    }
    if delete_when_downloaded:
        payload["delete_token_hash"] = hashlib.sha256(DELETE_TOKEN.encode("utf-8")).hexdigest()
        payload["delete_token_enc"] = {
            "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
            "ciphertext_b64": base64.b64encode(b"opaque-delete-token").decode("ascii"),
        }
    return E2EEUploadRequest.model_validate(payload)


def test_download_use_case_returns_payload_for_valid_password():
    upload = create_local_poc_upload_use_case(
        upload_file_bytes=b"hello use case",
        upload_file_content_type="text/plain",
        password="12345678",
        retention_minutes=60,
        delete_when_downloaded=False,
        file_name="hello.txt",
    )

    try:
        response = download_use_case(upload.upload_id, "12345678")
        assert response.file_name == "hello.txt"
        assert response.content_type == "text/plain"
        assert response.encoded_payload
    finally:
        _cleanup_server_upload(upload.upload_id)


def test_download_use_case_rejects_invalid_password():
    upload = create_local_poc_upload_use_case(
        upload_file_bytes=b"secret",
        upload_file_content_type="application/octet-stream",
        password="12345678",
        retention_minutes=60,
        delete_when_downloaded=False,
        file_name="secret.txt",
    )

    try:
        with pytest.raises(HTTPException) as exc:
            download_use_case(upload.upload_id, "wrong1")

        assert exc.value.status_code == 401
        assert exc.value.detail["error"]["code"] == "invalid_credentials"
    finally:
        _cleanup_server_upload(upload.upload_id)


def test_client_side_download_complete_deletes_when_token_matches():
    upload = create_client_side_e2ee_upload_use_case(_e2ee_request())

    try:
        payload = download_client_side_e2ee_use_case(upload.upload_id)
        assert payload.delete_token_enc is not None
        assert not hasattr(payload, "delete_token")

        deleted = complete_client_side_e2ee_download_use_case(upload.upload_id, DELETE_TOKEN)
        assert deleted["status"] == "deleted"

        with pytest.raises(HTTPException) as missing:
            download_client_side_e2ee_use_case(upload.upload_id)
        assert missing.value.status_code == 404
    finally:
        _cleanup_client_upload(upload.upload_id)


def test_client_side_download_complete_rejects_wrong_token():
    upload = create_client_side_e2ee_upload_use_case(_e2ee_request())

    try:
        with pytest.raises(HTTPException) as exc:
            complete_client_side_e2ee_download_use_case(upload.upload_id, "wrong-delete-token-0123456789")

        assert exc.value.status_code == 401
        assert exc.value.detail["error"]["code"] == "delete_token_invalid"
    finally:
        _cleanup_client_upload(upload.upload_id)


def test_client_side_download_complete_rejects_legacy_manifest_without_hash():
    upload = create_client_side_e2ee_upload_use_case(_e2ee_request())
    manifest_path = MANIFESTS_ROOT / f"{upload.upload_id}.json"

    try:
        metadata = _load_metadata(upload.upload_id)
        metadata.pop("delete_token_hash", None)
        manifest_path.write_text(json.dumps(metadata), encoding="utf-8")

        with pytest.raises(HTTPException) as exc:
            complete_client_side_e2ee_download_use_case(upload.upload_id, DELETE_TOKEN)

        assert exc.value.status_code == 401
    finally:
        _cleanup_client_upload(upload.upload_id)


def test_client_side_download_complete_is_noop_without_delete_flag():
    upload = create_client_side_e2ee_upload_use_case(_e2ee_request(delete_when_downloaded=False))

    try:
        payload = download_client_side_e2ee_use_case(upload.upload_id)
        assert payload.delete_token_enc is None

        result = complete_client_side_e2ee_download_use_case(upload.upload_id, DELETE_TOKEN)
        assert result["status"] == "noop"
    finally:
        _cleanup_client_upload(upload.upload_id)
