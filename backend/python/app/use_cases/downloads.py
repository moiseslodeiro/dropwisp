import binascii
import hashlib
import secrets

import app.storage as storage
from cryptography.exceptions import InvalidTag

from app.shared.chunking import DEFAULT_CONTENT_TYPE
from app.shared.crypto import (
    CHECK_TOKEN,
    PBKDF2_ITERATIONS,
    b64_decode,
    b64_encode,
    decrypt_from_b64,
    derive_key,
)
from app.shared.errors import (
    raise_http_error,
    raise_invalid_credentials,
    raise_link_not_found_or_expired,
    raise_manifest_invalid,
)
from app.shared.storage_metadata import (
    decrypt_chunks_or_error,
    decrypt_manifest_and_files_or_error,
    read_active_manifest_or_404,
    validate_client_e2ee_chunk_or_error,
)
from app.schemas import DownloadResponse, E2EEDownloadResponse


def download_use_case(download_id: str, password: str) -> DownloadResponse:
    # Missing/expired ids and wrong passwords share one response so the
    # endpoint cannot be used to enumerate valid upload ids.
    metadata, expires_at = read_active_manifest_or_404(
        download_id,
        on_unavailable=raise_invalid_credentials,
    )

    try:
        salt = b64_decode(metadata["salt"])
        check_token_ciphertext = metadata["enc"]
    except (KeyError, TypeError, ValueError, UnicodeEncodeError, binascii.Error):
        raise_manifest_invalid()

    try:
        iterations = int(metadata.get("iter") or PBKDF2_ITERATIONS)
    except (TypeError, ValueError):
        iterations = PBKDF2_ITERATIONS

    key = derive_key(password.strip(), salt, iterations)

    try:
        check_token = decrypt_from_b64(key, check_token_ciphertext)
    except (InvalidTag, ValueError, TypeError, AttributeError, UnicodeEncodeError, binascii.Error):
        raise_invalid_credentials()

    if check_token != CHECK_TOKEN:
        raise_invalid_credentials()

    decrypted_manifest, decrypted_files = decrypt_manifest_and_files_or_error(key, metadata)
    file_bytes = decrypt_chunks_or_error(decrypted_files, key)
    delete_after_download = bool(decrypted_manifest.get("delete_when_downloaded", False))

    if delete_after_download:
        for chunk_id in decrypted_files:
            storage.delete_chunk(chunk_id)
        storage.delete_manifest(download_id)

    return DownloadResponse(
        download_id=download_id,
        encoded_payload=b64_encode(file_bytes),
        content_type=str(decrypted_manifest.get("content_type") or DEFAULT_CONTENT_TYPE),
        file_name=str(decrypted_manifest.get("name") or f"{download_id}.bin"),
        expires_at=expires_at,
    )


def download_client_side_e2ee_use_case(download_id: str) -> E2EEDownloadResponse:
    metadata, expires_at = read_active_manifest_or_404(download_id)
    enc, _, ciphertext_b64 = validate_client_e2ee_chunk_or_error(metadata)
    file_name_enc = metadata.get("file_name_enc") or {}
    if not file_name_enc.get("nonce_b64") or not file_name_enc.get("ciphertext_b64"):
        raise_manifest_invalid()

    delete_token_enc = None
    if bool(metadata.get("delete_when_downloaded", False)):
        stored_delete_token_enc = metadata.get("delete_token_enc") or {}
        token_nonce = stored_delete_token_enc.get("nonce_b64")
        token_ciphertext = stored_delete_token_enc.get("ciphertext_b64")
        if isinstance(token_nonce, str) and token_nonce and isinstance(token_ciphertext, str) and token_ciphertext:
            delete_token_enc = {
                "nonce_b64": token_nonce,
                "ciphertext_b64": token_ciphertext,
            }

    return E2EEDownloadResponse(
        download_id=download_id,
        content_type=str(metadata.get("content_type") or DEFAULT_CONTENT_TYPE),
        expires_at=expires_at,
        kdf=metadata.get("kdf") or {},
        enc={"nonce_b64": str(enc.get("nonce_b64") or ""), "ciphertext_b64": ciphertext_b64},
        file_name_enc={
            "nonce_b64": str(file_name_enc.get("nonce_b64") or ""),
            "ciphertext_b64": str(file_name_enc.get("ciphertext_b64") or ""),
        },
        delete_token_enc=delete_token_enc,
    )


def complete_client_side_e2ee_download_use_case(download_id: str, delete_token: str) -> dict[str, str]:
    metadata, _ = read_active_manifest_or_404(download_id)
    if metadata.get("mode") != "e2ee-client":
        raise_link_not_found_or_expired()

    if not bool(metadata.get("delete_when_downloaded", False)):
        return {"status": "noop", "download_id": download_id}

    expected_hash = str(metadata.get("delete_token_hash") or "")
    provided_hash = hashlib.sha256(delete_token.encode("utf-8")).hexdigest()

    # Manifests created before the hashed-token migration have no hash and
    # therefore cannot authorize deletion. They remain protected by expiry.
    if not expected_hash or not secrets.compare_digest(expected_hash, provided_hash):
        raise_http_error(401, "delete_token_invalid", "Download completion token is invalid.")

    enc = metadata.get("enc") or {}
    chunk_id = enc.get("chunk_id")
    if isinstance(chunk_id, str) and chunk_id:
        storage.delete_chunk(chunk_id)

    storage.delete_manifest(download_id)

    return {"status": "deleted", "download_id": download_id}
