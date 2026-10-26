import json
from datetime import datetime, timedelta, timezone

from app.storage_adapters import local
from app.use_cases.internal import cleanup_expired_uploads_use_case


def test_cleanup_expired_uploads_deletes_expired_client_e2ee_artifacts():
    upload_id = "testcleanup001"
    chunk_id = "testcleanupchunk001"
    manifest_path = local.local_manifests_root() / f"{upload_id}.json"
    chunk_path = local.local_chunks_root() / chunk_id

    chunk_path.write_bytes(b"cipher")
    manifest_path.write_text(
        json.dumps(
            {
                "v": 2,
                "mode": "e2ee-client",
                "enc": {"chunk_id": chunk_id},
                "expires_at": (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat(),
            }
        ),
        encoding="utf-8",
    )

    result = cleanup_expired_uploads_use_case()

    assert result["deleted"] >= 1
    assert not manifest_path.exists()
    assert not chunk_path.exists()
