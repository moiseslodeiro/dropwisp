import binascii
import json
from collections.abc import Callable
from datetime import datetime, timezone

from cryptography.exceptions import InvalidTag

import app.storage as storage
from app.shared.crypto import b64_encode, decrypt_from_b64, decrypt_from_bytes
from app.shared.errors import raise_link_not_found_or_expired, raise_manifest_invalid


def read_active_manifest_or_404(
    upload_id: str,
    *,
    on_unavailable: Callable[[], None] = raise_link_not_found_or_expired,
) -> tuple[dict, datetime]:
    """Read an active manifest or call ``on_unavailable``.

    The default raises the usual 404. Download endpoints can pass a handler
    that raises a generic authentication error instead, so missing/expired ids
    and wrong passwords are indistinguishable.
    """
    if not storage.manifest_exists(upload_id):
        on_unavailable()

    try:
        metadata = storage.read_manifest(upload_id)
        if not isinstance(metadata, dict):
            raise ValueError("manifest must be an object")
        expires_at = datetime.fromisoformat(str(metadata["expires_at"]))
    except (json.JSONDecodeError, KeyError, TypeError, ValueError):
        on_unavailable()

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at < datetime.now(timezone.utc):
        on_unavailable()

    return metadata, expires_at


def decrypt_manifest_and_files_or_error(key: bytes, metadata: dict) -> tuple[dict, list[str]]:
    try:
        decrypted_manifest = json.loads(decrypt_from_b64(key, metadata["manifest"]).decode("utf-8"))
        decrypted_files = json.loads(decrypt_from_b64(key, metadata["files"][0]).decode("utf-8"))
    except (InvalidTag, KeyError, IndexError, TypeError, ValueError, UnicodeDecodeError, json.JSONDecodeError, binascii.Error):
        raise_manifest_invalid()

    if not isinstance(decrypted_manifest, dict) or not isinstance(decrypted_files, list):
        raise_manifest_invalid()

    if decrypted_manifest.get("chunks") != decrypted_files:
        raise_manifest_invalid()

    for chunk_id in decrypted_files:
        if not isinstance(chunk_id, str) or not chunk_id:
            raise_manifest_invalid()

    return decrypted_manifest, decrypted_files


def decrypt_chunks_or_error(chunk_ids: list[str], key: bytes) -> bytes:
    plain_chunks: list[bytes] = []
    for chunk_id in chunk_ids:
        if not storage.chunk_exists(chunk_id):
            raise_link_not_found_or_expired()
        try:
            plain_chunks.append(decrypt_from_bytes(key, storage.read_chunk(chunk_id)))
        except (FileNotFoundError, OSError):
            raise_link_not_found_or_expired()
        except (InvalidTag, ValueError):
            raise_manifest_invalid()

    return b"".join(plain_chunks)


def validate_client_e2ee_chunk_or_error(metadata: dict) -> tuple[dict, str, str]:
    if metadata.get("mode") != "e2ee-client":
        raise_link_not_found_or_expired()

    enc = metadata.get("enc") or {}
    chunk_id = enc.get("chunk_id")
    nonce_b64 = enc.get("nonce_b64")
    if not isinstance(chunk_id, str) or not chunk_id:
        raise_manifest_invalid()
    if not isinstance(nonce_b64, str) or not nonce_b64:
        raise_manifest_invalid()

    kdf = metadata.get("kdf") or {}
    if not isinstance(kdf.get("salt_b64"), str) or not kdf.get("salt_b64"):
        raise_manifest_invalid()
    if not isinstance(kdf.get("iterations"), int):
        raise_manifest_invalid()

    if not storage.chunk_exists(chunk_id):
        raise_link_not_found_or_expired()

    try:
        encrypted_chunk = storage.read_chunk(chunk_id)
    except (FileNotFoundError, OSError):
        raise_link_not_found_or_expired()

    return enc, chunk_id, b64_encode(encrypted_chunk)


def cleanup_upload_chunks_best_effort(metadata: dict) -> None:
    mode = metadata.get("mode")
    if mode == "e2ee-client":
        enc = metadata.get("enc") or {}
        chunk_id = enc.get("chunk_id")
        if isinstance(chunk_id, str) and chunk_id:
            storage.delete_chunk(chunk_id)
        return

    # v1 server-side uploads: chunk ids are stored as plaintext metadata so the
    # cleanup job can find them without the user's password.
    raw_chunks = metadata.get("chunk_ids")
    if not isinstance(raw_chunks, list):
        # Backward compatibility for manifests created before chunk_ids was added.
        raw_chunks = metadata.get("_chunk_ids")

    if isinstance(raw_chunks, list):
        for chunk_id in raw_chunks:
            if isinstance(chunk_id, str) and chunk_id:
                storage.delete_chunk(chunk_id)
