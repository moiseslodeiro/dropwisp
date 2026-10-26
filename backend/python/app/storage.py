"""
Storage abstraction for chunks and manifests.

Controlled by STORAGE_BACKEND env var:
  - "local" (default): files are stored under <repo>/tmp/{chunks,manifests}/
  - "gcs": blobs are stored in Google Cloud Storage under CHUNK_BUCKET.
           Chunks go to  gs://<CHUNK_BUCKET>/chunks/<id>
           Manifests go to gs://<CHUNK_BUCKET>/manifests/<id>.json
"""

from __future__ import annotations

from app.config import settings
from app.storage_adapters import gcs, local


def _backend_module():
    backends = {
        "local": local,
        "gcs": gcs,
    }
    backend_name = settings.storage_backend.strip().lower()
    backend = backends.get(backend_name)
    if backend is None:
        allowed = ", ".join(sorted(backends.keys()))
        raise ValueError(f"Unsupported STORAGE_BACKEND '{settings.storage_backend}'. Allowed values: {allowed}.")
    return backend

def chunk_exists(chunk_id: str) -> bool:
    return _backend_module().chunk_exists(chunk_id)


def read_chunk(chunk_id: str) -> bytes:
    return _backend_module().read_chunk(chunk_id)


def write_chunk(chunk_id: str, data: bytes) -> None:
    _backend_module().write_chunk(chunk_id, data)


def delete_chunk(chunk_id: str) -> None:
    _backend_module().delete_chunk(chunk_id)


def manifest_exists(upload_id: str) -> bool:
    return _backend_module().manifest_exists(upload_id)


def read_manifest(upload_id: str) -> dict:
    return _backend_module().read_manifest(upload_id)


def write_manifest(upload_id: str, metadata: dict) -> None:
    _backend_module().write_manifest(upload_id, metadata)


def delete_manifest(upload_id: str) -> None:
    _backend_module().delete_manifest(upload_id)


def list_manifest_ids() -> list[str]:
    """Return all upload IDs that have a manifest (used by cleanup)."""
    return _backend_module().list_manifest_ids()
