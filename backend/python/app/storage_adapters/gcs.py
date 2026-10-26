from __future__ import annotations

import json

from app.config import settings


def _gcs_client():
    from google.cloud import storage as gcs  # type: ignore[import-untyped]
    return gcs.Client()


def _gcs_bucket():
    return _gcs_client().bucket(settings.chunk_bucket)


def chunk_exists(chunk_id: str) -> bool:
    return _gcs_bucket().blob(f"chunks/{chunk_id}").exists()


def read_chunk(chunk_id: str) -> bytes:
    return _gcs_bucket().blob(f"chunks/{chunk_id}").download_as_bytes()


def write_chunk(chunk_id: str, data: bytes) -> None:
    _gcs_bucket().blob(f"chunks/{chunk_id}").upload_from_string(data, content_type="application/octet-stream")


def delete_chunk(chunk_id: str) -> None:
    blob = _gcs_bucket().blob(f"chunks/{chunk_id}")
    if blob.exists():
        blob.delete()


def manifest_exists(upload_id: str) -> bool:
    return _gcs_bucket().blob(f"manifests/{upload_id}.json").exists()


def read_manifest(upload_id: str) -> dict:
    raw = _gcs_bucket().blob(f"manifests/{upload_id}.json").download_as_text(encoding="utf-8")
    return json.loads(raw)


def write_manifest(upload_id: str, metadata: dict) -> None:
    payload = json.dumps(metadata)
    _gcs_bucket().blob(f"manifests/{upload_id}.json").upload_from_string(payload, content_type="application/json")


def delete_manifest(upload_id: str) -> None:
    blob = _gcs_bucket().blob(f"manifests/{upload_id}.json")
    if blob.exists():
        blob.delete()


def list_manifest_ids() -> list[str]:
    blobs = _gcs_client().list_blobs(settings.chunk_bucket, prefix="manifests/")
    ids = []
    for blob in blobs:
        name = blob.name
        if name.endswith(".json"):
            ids.append(name[len("manifests/") : -len(".json")])
    return ids
