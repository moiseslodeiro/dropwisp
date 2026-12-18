import binascii
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from app.config import settings
import app.storage as storage
from app.shared.chunking import (
    DEFAULT_CONTENT_TYPE,
    chunk_count,
    choose_chunk_size,
    iter_chunk_ranges,
)
from app.shared.crypto import (
    CHECK_TOKEN,
    PBKDF2_ITERATIONS,
    b64_decode,
    b64_encode,
    derive_key,
    encrypt_to_b64,
    encrypt_to_bytes,
)
from app.shared.errors import raise_http_error
from app.shared.identifiers import (
    default_short_url,
    make_upload_id,
)
from app.shared.validation import (
    validate_file_extension_or_error,
    validate_retention_or_error,
)
from app.schemas import (
    MIN_PASSWORD_LENGTH,
    CreateUploadRequest,
    CreateUploadResponse,
    E2EEUploadRequest,
)


def create_upload_stub_use_case(request: CreateUploadRequest) -> CreateUploadResponse:
    validate_retention_or_error(request.retentionMinutes)
    return CreateUploadResponse(
        upload_id="stub-upload-id",
        short_url="https://example.com/d/stub-upload-id",
        chunk_strategy="fixed-size",
    )


def create_local_poc_upload_use_case(
    upload_file_bytes: bytes,
    upload_file_content_type: str | None,
    password: str,
    retention_minutes: int,
    delete_when_downloaded: bool,
    file_name: str,
    request_base_url: str = "",
) -> CreateUploadResponse:
    resolved_file_name = file_name.strip()

    if not resolved_file_name:
        raise_http_error(400, "file_name_required", "File name is required for upload.")

    if len(password.strip()) < MIN_PASSWORD_LENGTH:
        raise_http_error(
            400,
            "password_too_short",
            f"Password must contain at least {MIN_PASSWORD_LENGTH} characters.",
        )

    validate_file_extension_or_error(resolved_file_name)
    validate_retention_or_error(retention_minutes)

    if len(upload_file_bytes) == 0:
        raise_http_error(400, "file_required", "A non-empty file payload is required.")

    max_size_bytes = settings.max_file_size_mb * 1024 * 1024
    if len(upload_file_bytes) > max_size_bytes:
        raise_http_error(413, "file_too_large", f"File exceeds maximum size of {settings.max_file_size_mb} MB.")

    upload_id = make_upload_id()
    safe_name = Path(resolved_file_name).name
    selected_chunk_size = choose_chunk_size(len(upload_file_bytes))

    salt = os.urandom(16)
    key = derive_key(password.strip(), salt)
    encrypted_chunk_ids: list[str] = []

    try:
        for offset in iter_chunk_ranges(len(upload_file_bytes), selected_chunk_size):
            chunk_id = uuid4().hex
            chunk_plain = upload_file_bytes[offset : offset + selected_chunk_size]
            chunk_cipher = encrypt_to_bytes(key, chunk_plain)
            storage.write_chunk(chunk_id, chunk_cipher)
            encrypted_chunk_ids.append(chunk_id)

        manifest = {
            "name": safe_name,
            "size": len(upload_file_bytes),
            "chunk_size": selected_chunk_size,
            "chunk_count": chunk_count(len(upload_file_bytes), selected_chunk_size),
            "content_type": upload_file_content_type or DEFAULT_CONTENT_TYPE,
            "delete_when_downloaded": delete_when_downloaded,
            "chunks": encrypted_chunk_ids,
        }

        expires_at = datetime.now(timezone.utc) + timedelta(minutes=retention_minutes)
        metadata = {
            "v": 1,
            "salt": b64_encode(salt),
            "iter": PBKDF2_ITERATIONS,
            "enc": encrypt_to_b64(key, CHECK_TOKEN),
            "files": [encrypt_to_b64(key, json.dumps(encrypted_chunk_ids).encode("utf-8"))],
            "manifest": encrypt_to_b64(key, json.dumps(manifest).encode("utf-8")),
            # Plaintext chunk ids let the cleanup job delete expired objects
            # without needing the upload password.
            "chunk_ids": encrypted_chunk_ids,
            "expires_at": expires_at.isoformat(),
        }
        storage.write_manifest(upload_id, metadata)
    except Exception:
        # Never leave orphaned ciphertext behind if the upload fails midway.
        for chunk_id in encrypted_chunk_ids:
            try:
                storage.delete_chunk(chunk_id)
            except Exception:  # noqa: BLE001
                pass
        raise

    return CreateUploadResponse(
        upload_id=upload_id,
        short_url=default_short_url(upload_id, request_base_url),
        chunk_strategy="encrypted-adaptive-size",
    )


DELETE_TOKEN_HASH_RE = re.compile(r"^[0-9a-f]{64}$")


def _decode_b64_or_error(value: str, field: str) -> bytes:
    try:
        return b64_decode(value)
    except (binascii.Error, ValueError, AttributeError, UnicodeEncodeError):
        raise_http_error(400, "invalid_payload", f"{field} is not valid base64.")


def create_client_side_e2ee_upload_use_case(
    request: E2EEUploadRequest,
    request_base_url: str = "",
) -> CreateUploadResponse:
    validate_retention_or_error(request.retention_minutes)

    salt = _decode_b64_or_error(request.kdf.salt_b64, "KDF salt")
    nonce = _decode_b64_or_error(request.enc.nonce_b64, "Encryption nonce")
    ciphertext = _decode_b64_or_error(request.enc.ciphertext_b64, "Encrypted payload")
    name_nonce = _decode_b64_or_error(request.file_name_enc.nonce_b64, "Encrypted file name nonce")
    name_ciphertext = _decode_b64_or_error(request.file_name_enc.ciphertext_b64, "Encrypted file name")

    if len(salt) < 16:
        raise_http_error(400, "invalid_payload", "KDF salt is invalid.")

    if len(nonce) != 12:
        raise_http_error(400, "invalid_payload", "Encryption nonce is invalid.")

    if len(ciphertext) == 0:
        raise_http_error(400, "file_required", "A non-empty encrypted payload is required.")

    if len(name_nonce) != 12:
        raise_http_error(400, "invalid_payload", "Encrypted file name nonce is invalid.")

    if len(name_ciphertext) == 0:
        raise_http_error(400, "invalid_payload", "Encrypted file name is required.")

    max_size_bytes = settings.max_file_size_mb * 1024 * 1024
    # AES-GCM appends a 16-byte authentication tag to the ciphertext.
    if len(ciphertext) > max_size_bytes + 16:
        raise_http_error(413, "file_too_large", f"File exceeds maximum size of {settings.max_file_size_mb} MB.")

    delete_token_hash: str | None = None
    delete_token_enc: dict[str, str] | None = None

    if request.delete_when_downloaded:
        if not request.delete_token_hash or not request.delete_token_enc:
            raise_http_error(
                400,
                "invalid_payload",
                "Deletion token metadata is required when delete_when_downloaded is enabled.",
            )

        if not DELETE_TOKEN_HASH_RE.fullmatch(request.delete_token_hash):
            raise_http_error(400, "invalid_payload", "Deletion token hash is invalid.")

        delete_nonce = _decode_b64_or_error(request.delete_token_enc.nonce_b64, "Deletion token nonce")
        delete_ciphertext = _decode_b64_or_error(
            request.delete_token_enc.ciphertext_b64,
            "Deletion token ciphertext",
        )

        if len(delete_nonce) != 12:
            raise_http_error(400, "invalid_payload", "Deletion token nonce is invalid.")

        if len(delete_ciphertext) == 0:
            raise_http_error(400, "invalid_payload", "Deletion token ciphertext is required.")

        delete_token_hash = request.delete_token_hash
        delete_token_enc = {
            "nonce_b64": request.delete_token_enc.nonce_b64,
            "ciphertext_b64": request.delete_token_enc.ciphertext_b64,
        }

    upload_id = make_upload_id()
    chunk_id = uuid4().hex

    try:
        storage.write_chunk(chunk_id, ciphertext)

        expires_at = datetime.now(timezone.utc) + timedelta(minutes=request.retention_minutes)
        metadata = {
            "v": 2,
            "mode": "e2ee-client",
            "content_type": request.content_type,
            "delete_when_downloaded": request.delete_when_downloaded,
            "kdf": {
                "salt_b64": request.kdf.salt_b64,
                "iterations": request.kdf.iterations,
            },
            "enc": {
                "nonce_b64": request.enc.nonce_b64,
                "chunk_id": chunk_id,
            },
            "file_name_enc": {
                "nonce_b64": request.file_name_enc.nonce_b64,
                "ciphertext_b64": request.file_name_enc.ciphertext_b64,
            },
            "expires_at": expires_at.isoformat(),
        }

        if delete_token_hash and delete_token_enc:
            metadata["delete_token_hash"] = delete_token_hash
            metadata["delete_token_enc"] = delete_token_enc

        storage.write_manifest(upload_id, metadata)
    except Exception:
        try:
            storage.delete_chunk(chunk_id)
        except Exception:  # noqa: BLE001
            pass
        raise

    return CreateUploadResponse(
        upload_id=upload_id,
        short_url=default_short_url(upload_id, request_base_url),
        chunk_strategy="client-side-e2ee-single",
    )
