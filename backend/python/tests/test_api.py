import base64
import hashlib
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from starlette.requests import Request

from app.main import app
from app.config import settings
from app.routers import api as api_router
from app.shared import rate_limit as rate_limit_shared
from app.storage_adapters import local


client = TestClient(app)


def _decrypt_payload(key: bytes, payload: bytes) -> bytes:
    nonce = payload[:12]
    ciphertext = payload[12:]
    return AESGCM(key).decrypt(nonce, ciphertext, None)


def _decrypt_b64_payload(key: bytes, payload: str) -> bytes:
    return _decrypt_payload(key, base64.b64decode(payload.encode("ascii")))


def _manifest_for_upload(upload_id: str, password: str) -> dict:
    metadata_path = _metadata_path(upload_id)
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    salt = base64.b64decode(metadata["salt"].encode("ascii"))
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, metadata["iter"], dklen=32)
    return json.loads(_decrypt_b64_payload(key, metadata["manifest"]).decode("utf-8"))


def _metadata_path(upload_id: str) -> Path:
    return local.local_manifests_root() / f"{upload_id}.json"


def _poc_upload(
    content: bytes,
    file_name: str = "sample.txt",
    password: str = "12345678",
    retention_minutes: int = 60,
    delete_when_downloaded: bool = False,
    content_type: str = "application/octet-stream",
):
    return client.post(
        "/v1/poc/uploads",
        files={"upload_file": (file_name, content, content_type)},
        data={
            "file_name": file_name,
            "password": password,
            "retention_minutes": str(retention_minutes),
            "delete_when_downloaded": "true" if delete_when_downloaded else "false",
        },
    )


def test_health_and_ready():
    health = client.get("/healthz")
    ready = client.get("/readyz")

    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"


def test_upload_requires_password():
    response = client.post(
        "/v1/uploads",
        json={"fileName": "demo.txt", "retentionMinutes": 60, "password": ""},
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "password_required"


def test_upload_rejects_short_password():
    for password in ("1234", "1234567"):
        response = client.post(
            "/v1/uploads",
            json={"fileName": "demo.txt", "retentionMinutes": 60, "password": password},
        )
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "password_too_short"


def test_upload_success_contract():
    response = client.post(
        "/v1/uploads",
        json={"fileName": "demo.txt", "retentionMinutes": 60, "password": "pass1234"},
    )
    assert response.status_code == 202
    data = response.json()
    assert data["upload_id"] == "stub-upload-id"
    assert data["short_url"].startswith("https://example.com/d/")


def test_poc_upload_rejects_short_password():
    response = _poc_upload(content=b"short-password", file_name="short.txt", password="1234567")

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "password_too_short"
    assert "8" in response.json()["error"]["message"]


def test_download_missing_and_invalid_password_contract():
    missing = client.post("/v1/downloads/abc123", json={"password": ""})

    upload = _poc_upload(content=b"test-content", file_name="demo.txt", password="valid-pass")
    upload_id = upload.json()["upload_id"]
    invalid = client.post(f"/v1/downloads/{upload_id}", json={"password": "invalid"})
    unknown = client.post("/v1/downloads/unknown-id", json={"password": "invalid"})

    assert missing.status_code == 400
    assert missing.json()["error"]["code"] == "password_required"

    assert invalid.status_code == 401
    assert invalid.json()["error"]["code"] == "invalid_credentials"

    # A missing id and a wrong password must be indistinguishable so the
    # endpoint cannot be used to enumerate valid upload ids.
    assert unknown.status_code == invalid.status_code
    assert unknown.json() == invalid.json()

    # Downloads still accept short passwords so links created before the
    # 8-character policy remain usable.
    legacy_short = client.post(f"/v1/downloads/{upload_id}", json={"password": "1234"})
    assert legacy_short.status_code == 401
    assert legacy_short.json()["error"]["code"] == "invalid_credentials"


def test_download_expired_link_contract():
    expired = client.post("/v1/downloads/expired", json={"password": "valid-pass"})
    assert expired.status_code == 401
    assert expired.json()["error"]["code"] == "invalid_credentials"


def test_local_poc_upload_writes_file():
    response = _poc_upload(content=b"sample-content", file_name="sample.txt")

    assert response.status_code == 202
    data = response.json()
    assert data["chunk_strategy"] == "encrypted-adaptive-size"
    assert len(data["upload_id"]) == 6
    assert data["upload_id"].isalnum()
    assert data["short_url"].endswith(f"/d/{data['upload_id']}")


def test_upload_short_url_uses_request_host():
    lan_client = TestClient(app, base_url="http://192.168.31.62:5173")
    response = lan_client.post(
        "/v1/poc/uploads",
        files={"upload_file": ("sample.txt", b"lan-upload", "text/plain")},
        data={
            "file_name": "sample.txt",
            "password": "12345678",
            "retention_minutes": "60",
            "delete_when_downloaded": "false",
        },
    )

    assert response.status_code == 202
    data = response.json()
    assert data["short_url"] == f"http://192.168.31.62:5173/d/{data['upload_id']}"


def test_e2ee_upload_short_url_uses_request_host():
    lan_client = TestClient(app, base_url="http://192.168.31.62:5173")
    response = lan_client.post(
        "/v1/e2ee/uploads",
        json={
            "retention_minutes": 60,
            "content_type": "text/plain",
            "delete_when_downloaded": False,
            "kdf": {
                "salt_b64": base64.b64encode(b"0123456789abcdef").decode("ascii"),
                "iterations": 210000,
            },
            "enc": {
                "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
                "ciphertext_b64": base64.b64encode(b"opaque-encrypted-payload").decode("ascii"),
            },
            "file_name_enc": {
                "nonce_b64": base64.b64encode(b"210987654321").decode("ascii"),
                "ciphertext_b64": base64.b64encode(b"encrypted-name").decode("ascii"),
            },
        },
    )

    assert response.status_code == 202
    data = response.json()
    assert data["short_url"] == f"http://192.168.31.62:5173/d/{data['upload_id']}"


def test_local_poc_upload_allows_one_minute_retention_in_dev():
    original_env = settings.app_env
    settings.app_env = "dev"
    try:
        response = _poc_upload(content=b"tiny", file_name="tiny.txt", retention_minutes=1)
        assert response.status_code == 202
    finally:
        settings.app_env = original_env


def test_local_poc_upload_rejects_file_over_configured_max_size():
    original_max_mb = settings.max_file_size_mb
    settings.max_file_size_mb = 1
    try:
        payload = b"x" * (1024 * 1024 + 1)
        response = _poc_upload(content=payload, file_name="too-big.txt")
        assert response.status_code == 413
        assert response.json()["error"]["code"] == "file_too_large"
    finally:
        settings.max_file_size_mb = original_max_mb


def test_adaptive_chunking_uses_smaller_chunks_for_small_files():
    payload = b"a" * (900 * 1024)
    response = _poc_upload(content=payload, file_name="small.txt")

    assert response.status_code == 202
    upload_id = response.json()["upload_id"]
    manifest = _manifest_for_upload(upload_id, "12345678")
    assert manifest["size"] == len(payload)
    assert manifest["chunk_count"] >= 4
    assert manifest["chunk_size"] < 1024 * 1024


def test_adaptive_chunking_uses_megabyte_chunks_for_large_files():
    payload = b"b" * (5 * 1024 * 1024)
    response = _poc_upload(content=payload, file_name="large.txt")

    assert response.status_code == 202
    upload_id = response.json()["upload_id"]
    manifest = _manifest_for_upload(upload_id, "12345678")
    assert manifest["size"] == len(payload)
    assert manifest["chunk_size"] >= 4 * 1024 * 1024
    assert manifest["chunk_count"] <= 2


def test_local_poc_upload_download_roundtrip_and_invalid_password():
    upload = _poc_upload(content=b"hello secure world", file_name="sample.txt")

    assert upload.status_code == 202
    upload_id = upload.json()["upload_id"]

    invalid = client.post(f"/v1/downloads/{upload_id}", json={"password": "wrong1"})
    assert invalid.status_code == 401
    assert invalid.json()["error"]["code"] == "invalid_credentials"

    downloaded = client.post(f"/v1/downloads/{upload_id}", json={"password": "12345678"})
    assert downloaded.status_code == 200
    payload = downloaded.json()
    assert payload["file_name"] == "sample.txt"
    assert payload["content_type"] == "application/octet-stream"
    assert base64.b64decode(payload["encoded_payload"]) == b"hello secure world"


def test_delete_when_downloaded_defaults_to_false():
    upload = _poc_upload(content=b"default-delete-flag", file_name="default.txt")
    assert upload.status_code == 202
    upload_id = upload.json()["upload_id"]
    manifest = _manifest_for_upload(upload_id, "12345678")
    assert manifest["delete_when_downloaded"] is False


def test_delete_when_downloaded_true_deletes_manifest_and_chunks_after_success():
    upload = _poc_upload(content=b"delete-after-success", file_name="delete.txt", delete_when_downloaded=True)
    assert upload.status_code == 202
    upload_id = upload.json()["upload_id"]
    manifest = _manifest_for_upload(upload_id, "12345678")
    metadata_path = _metadata_path(upload_id)
    chunk_paths = [local.local_chunks_root() / chunk_id for chunk_id in manifest["chunks"]]

    assert manifest["delete_when_downloaded"] is True
    assert metadata_path.exists()
    for chunk_path in chunk_paths:
        assert chunk_path.exists()

    downloaded = client.post(f"/v1/downloads/{upload_id}", json={"password": "12345678"})
    assert downloaded.status_code == 200

    assert not metadata_path.exists()
    for chunk_path in chunk_paths:
        assert not chunk_path.exists()

    missing_after_delete = client.post(f"/v1/downloads/{upload_id}", json={"password": "12345678"})
    assert missing_after_delete.status_code == 401
    assert missing_after_delete.json()["error"]["code"] == "invalid_credentials"


def test_delete_when_downloaded_true_does_not_delete_on_invalid_password():
    upload = _poc_upload(content=b"keep-on-invalid-password", file_name="keep.txt", delete_when_downloaded=True)
    assert upload.status_code == 202
    upload_id = upload.json()["upload_id"]
    manifest = _manifest_for_upload(upload_id, "12345678")
    metadata_path = _metadata_path(upload_id)
    chunk_paths = [local.local_chunks_root() / chunk_id for chunk_id in manifest["chunks"]]

    invalid = client.post(f"/v1/downloads/{upload_id}", json={"password": "wrong1"})
    assert invalid.status_code == 401

    assert metadata_path.exists()
    for chunk_path in chunk_paths:
        assert chunk_path.exists()


def test_client_side_e2ee_upload_download_roundtrip_contract():
    ciphertext_b64 = base64.b64encode(b"opaque-encrypted-payload").decode("ascii")
    file_name_ciphertext_b64 = base64.b64encode(b"encrypted-name").decode("ascii")
    upload = client.post(
        "/v1/e2ee/uploads",
        json={
            "retention_minutes": 60,
            "content_type": "text/plain",
            "delete_when_downloaded": False,
            "kdf": {
                "salt_b64": base64.b64encode(b"0123456789abcdef").decode("ascii"),
                "iterations": 210000,
            },
            "enc": {
                "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
                "ciphertext_b64": ciphertext_b64,
            },
            "file_name_enc": {
                "nonce_b64": base64.b64encode(b"210987654321").decode("ascii"),
                "ciphertext_b64": file_name_ciphertext_b64,
            },
        },
    )

    assert upload.status_code == 202
    upload_id = upload.json()["upload_id"]

    download = client.post(f"/v1/e2ee/downloads/{upload_id}")
    assert download.status_code == 200
    payload = download.json()
    assert payload["content_type"] == "text/plain"
    assert payload["enc"]["ciphertext_b64"] == ciphertext_b64
    assert payload["file_name_enc"]["ciphertext_b64"] == file_name_ciphertext_b64


def test_client_side_e2ee_delete_when_downloaded_removes_artifacts():
    delete_token = "api-delete-token-0123456789abcdef"
    upload = client.post(
        "/v1/e2ee/uploads",
        json={
            "retention_minutes": 60,
            "content_type": "application/octet-stream",
            "delete_when_downloaded": True,
            "kdf": {
                "salt_b64": base64.b64encode(b"fedcba9876543210").decode("ascii"),
                "iterations": 210000,
            },
            "enc": {
                "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
                "ciphertext_b64": base64.b64encode(b"opaque-data").decode("ascii"),
            },
            "file_name_enc": {
                "nonce_b64": base64.b64encode(b"210987654321").decode("ascii"),
                "ciphertext_b64": base64.b64encode(b"opaque-name").decode("ascii"),
            },
            "delete_token_hash": hashlib.sha256(delete_token.encode("utf-8")).hexdigest(),
            "delete_token_enc": {
                "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
                "ciphertext_b64": base64.b64encode(b"encrypted-delete-token").decode("ascii"),
            },
        },
    )
    assert upload.status_code == 202
    upload_id = upload.json()["upload_id"]

    first_download = client.post(f"/v1/e2ee/downloads/{upload_id}")
    assert first_download.status_code == 200
    assert "delete_token" not in first_download.json()
    assert first_download.json()["delete_token_enc"]["ciphertext_b64"]

    still_available = client.post(f"/v1/e2ee/downloads/{upload_id}")
    assert still_available.status_code == 200

    invalid_complete = client.post(f"/v1/e2ee/downloads/{upload_id}/complete", json={"delete_token": "wrong-token-0123456789"})
    assert invalid_complete.status_code == 401

    completed = client.post(f"/v1/e2ee/downloads/{upload_id}/complete", json={"delete_token": delete_token})
    assert completed.status_code == 200

    missing_after_delete = client.post(f"/v1/e2ee/downloads/{upload_id}")
    assert missing_after_delete.status_code == 404


def test_cleanup_endpoint_requires_valid_token():
    original_token = settings.internal_cleanup_token
    settings.internal_cleanup_token = "cleanup-secret-token"
    try:
        unauthorized = client.post("/internal/cleanup")
        assert unauthorized.status_code == 401
        assert unauthorized.json()["error"]["code"] == "cleanup_unauthorized"

        authorized = client.post("/internal/cleanup", headers={"X-Cleanup-Token": "cleanup-secret-token"})
        assert authorized.status_code == 200
        payload = authorized.json()
        assert "deleted" in payload
        assert "errors" in payload
    finally:
        settings.internal_cleanup_token = original_token


def test_download_rate_limit_returns_429_after_threshold():
    original_limit = rate_limit_shared.DOWNLOAD_RATE_LIMIT_MAX_ATTEMPTS
    rate_limit_shared.DOWNLOAD_RATE_LIMIT_MAX_ATTEMPTS = 2
    with api_router._rate_limit_lock:
        api_router._rate_limit_buckets.clear()

    try:
        first = client.post("/v1/downloads/notfound", json={"password": "valid-pass"})
        second = client.post("/v1/downloads/notfound", json={"password": "valid-pass"})
        third = client.post("/v1/downloads/notfound", json={"password": "valid-pass"})

        assert first.status_code == 401
        assert second.status_code == 401
        assert third.status_code == 429
        assert third.json()["error"]["code"] == "rate_limit_exceeded"
        assert int(third.headers["Retry-After"]) >= 1
    finally:
        rate_limit_shared.DOWNLOAD_RATE_LIMIT_MAX_ATTEMPTS = original_limit
        with api_router._rate_limit_lock:
            api_router._rate_limit_buckets.clear()


def _request_with_client(client_host: str, forwarded_for: str | None = None) -> Request:
    headers = []
    if forwarded_for is not None:
        headers.append((b"x-forwarded-for", forwarded_for.encode("ascii")))

    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/test",
            "raw_path": b"/test",
            "query_string": b"",
            "headers": headers,
            "client": (client_host, 1234),
            "server": ("testserver", 80),
            "scheme": "http",
            "http_version": "1.1",
            "root_path": "",
        }
    )


def test_rate_limit_ignores_forwarded_for_by_default():
    original_trust = settings.rate_limit_trust_proxy_headers
    settings.rate_limit_trust_proxy_headers = False
    try:
        request = _request_with_client("9.9.9.9", "198.51.100.10, 203.0.113.20")
        assert rate_limit_shared.client_ip(request) == "9.9.9.9"
    finally:
        settings.rate_limit_trust_proxy_headers = original_trust


def test_rate_limit_uses_last_forwarded_for_when_proxy_is_trusted():
    original_trust = settings.rate_limit_trust_proxy_headers
    settings.rate_limit_trust_proxy_headers = True
    try:
        request = _request_with_client("9.9.9.9", "198.51.100.10, 203.0.113.20")
        assert rate_limit_shared.client_ip(request) == "203.0.113.20"
    finally:
        settings.rate_limit_trust_proxy_headers = original_trust


def test_rate_limit_bucket_memory_is_bounded():
    original_cap = rate_limit_shared.RATE_LIMIT_MAX_BUCKETS
    original_trust = settings.rate_limit_trust_proxy_headers
    rate_limit_shared.RATE_LIMIT_MAX_BUCKETS = 2
    settings.rate_limit_trust_proxy_headers = False
    with api_router._rate_limit_lock:
        api_router._rate_limit_buckets.clear()

    try:
        for index in range(10):
            request = _request_with_client(f"10.0.0.{index}")
            rate_limit_shared.enforce_rate_limit_or_error(
                request,
                "/test",
                resource_key=str(index),
            )

        with api_router._rate_limit_lock:
            assert len(api_router._rate_limit_buckets) <= 2
    finally:
        rate_limit_shared.RATE_LIMIT_MAX_BUCKETS = original_cap
        settings.rate_limit_trust_proxy_headers = original_trust
        with api_router._rate_limit_lock:
            api_router._rate_limit_buckets.clear()


def test_upload_rate_limit_returns_429():
    original_limit = rate_limit_shared.UPLOAD_RATE_LIMIT_MAX_ATTEMPTS
    rate_limit_shared.UPLOAD_RATE_LIMIT_MAX_ATTEMPTS = 1
    with api_router._rate_limit_lock:
        api_router._rate_limit_buckets.clear()

    try:
        payload = {"fileName": "demo.txt", "retentionMinutes": 60, "password": "12345678"}
        first = client.post("/v1/uploads", json=payload)
        second = client.post("/v1/uploads", json=payload)

        assert first.status_code == 202
        assert second.status_code == 429
        assert second.json()["error"]["code"] == "rate_limit_exceeded"
        assert int(second.headers["Retry-After"]) >= 1
    finally:
        rate_limit_shared.UPLOAD_RATE_LIMIT_MAX_ATTEMPTS = original_limit
        with api_router._rate_limit_lock:
            api_router._rate_limit_buckets.clear()


def test_invalid_base64_returns_400_instead_of_500():
    response = client.post(
        "/v1/e2ee/uploads",
        json={
            "retention_minutes": 60,
            "content_type": "application/octet-stream",
            "delete_when_downloaded": False,
            "kdf": {"salt_b64": "not-base64!!", "iterations": 210000},
            "enc": {
                "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
                "ciphertext_b64": base64.b64encode(b"opaque-data").decode("ascii"),
            },
            "file_name_enc": {
                "nonce_b64": base64.b64encode(b"210987654321").decode("ascii"),
                "ciphertext_b64": base64.b64encode(b"opaque-name").decode("ascii"),
            },
        },
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_payload"


def test_security_headers_are_present():
    response = client.get("/healthz")

    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "no-referrer"
    assert response.headers["cache-control"] == "no-store"


def test_oversized_body_is_rejected_before_parsing():
    original_max_mb = settings.max_file_size_mb
    settings.max_file_size_mb = 1
    try:
        payload = b"x" * (4 * 1024 * 1024)
        response = client.post(
            "/v1/e2ee/uploads",
            json={
                "retention_minutes": 60,
                "content_type": "application/octet-stream",
                "delete_when_downloaded": False,
                "kdf": {
                    "salt_b64": base64.b64encode(b"0123456789abcdef").decode("ascii"),
                    "iterations": 210000,
                },
                "enc": {
                    "nonce_b64": base64.b64encode(b"123456789012").decode("ascii"),
                    "ciphertext_b64": base64.b64encode(payload).decode("ascii"),
                },
                "file_name_enc": {
                    "nonce_b64": base64.b64encode(b"210987654321").decode("ascii"),
                    "ciphertext_b64": base64.b64encode(b"opaque-name").decode("ascii"),
                },
            },
        )

        assert response.status_code == 413
        assert response.json()["error"]["code"] == "request_too_large"
    finally:
        settings.max_file_size_mb = original_max_mb


def test_malformed_manifest_returns_400_instead_of_500():
    upload_id = "badmanifest001"
    manifest_path = _metadata_path(upload_id)
    manifest_path.write_text(
        json.dumps(
            {
                "salt": "not-base64!!",
                "enc": "not-base64!!",
                "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat(),
            }
        ),
        encoding="utf-8",
    )

    try:
        response = client.post(f"/v1/downloads/{upload_id}", json={"password": "12345678"})
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "manifest_invalid"
    finally:
        if manifest_path.exists():
            manifest_path.unlink()


def test_upload_config_reflects_environment_limits():
    original_env = settings.app_env
    original_max_size = settings.max_file_size_mb
    original_max_retention = settings.max_retention_minutes
    try:
        settings.app_env = "dev"
        settings.max_file_size_mb = 50
        settings.max_retention_minutes = 1440
        response = client.get("/v1/config")
        assert response.status_code == 200
        assert response.json() == {
            "min_retention_minutes": 1,
            "max_retention_minutes": 1440,
            "max_file_size_mb": 50,
        }

        settings.app_env = "prod"
        settings.max_file_size_mb = 25
        settings.max_retention_minutes = 720
        response = client.get("/v1/config")
        assert response.status_code == 200
        assert response.json() == {
            "min_retention_minutes": 10,
            "max_retention_minutes": 720,
            "max_file_size_mb": 25,
        }
    finally:
        settings.app_env = original_env
        settings.max_file_size_mb = original_max_size
        settings.max_retention_minutes = original_max_retention
