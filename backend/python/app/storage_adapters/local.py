from __future__ import annotations

import json
from pathlib import Path


def local_root() -> Path:
    # local.py lives at backend/python/app/storage_adapters/local.py -> parents[3] = backend/
    return Path(__file__).resolve().parents[3] / "tmp"


def local_chunks_root() -> Path:
    root = local_root() / "chunks"
    root.mkdir(parents=True, exist_ok=True)
    return root


def local_manifests_root() -> Path:
    root = local_root() / "manifests"
    root.mkdir(parents=True, exist_ok=True)
    return root


def chunk_exists(chunk_id: str) -> bool:
    return (local_chunks_root() / chunk_id).exists()


def read_chunk(chunk_id: str) -> bytes:
    return (local_chunks_root() / chunk_id).read_bytes()


def write_chunk(chunk_id: str, data: bytes) -> None:
    (local_chunks_root() / chunk_id).write_bytes(data)


def delete_chunk(chunk_id: str) -> None:
    path = local_chunks_root() / chunk_id
    if path.exists():
        path.unlink()


def manifest_exists(upload_id: str) -> bool:
    return (local_manifests_root() / f"{upload_id}.json").exists()


def read_manifest(upload_id: str) -> dict:
    raw = (local_manifests_root() / f"{upload_id}.json").read_text(encoding="utf-8")
    return json.loads(raw)


def write_manifest(upload_id: str, metadata: dict) -> None:
    payload = json.dumps(metadata)
    (local_manifests_root() / f"{upload_id}.json").write_text(payload, encoding="utf-8")


def delete_manifest(upload_id: str) -> None:
    path = local_manifests_root() / f"{upload_id}.json"
    if path.exists():
        path.unlink()


def list_manifest_ids() -> list[str]:
    return [p.stem for p in local_manifests_root().glob("*.json")]
