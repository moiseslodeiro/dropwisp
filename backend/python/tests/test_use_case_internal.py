import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.use_cases.internal import cleanup_expired_uploads_use_case


TMP_ROOT = Path(__file__).resolve().parents[2] / "tmp"
MANIFESTS_ROOT = TMP_ROOT / "manifests"
CHUNKS_ROOT = TMP_ROOT / "chunks"


def test_cleanup_expired_uploads_deletes_expired_client_e2ee_artifacts():
    upload_id = "testcleanup001"
    chunk_id = "testcleanupchunk001"
    manifest_path = MANIFESTS_ROOT / f"{upload_id}.json"
    chunk_path = CHUNKS_ROOT / chunk_id

    MANIFESTS_ROOT.mkdir(parents=True, exist_ok=True)
    CHUNKS_ROOT.mkdir(parents=True, exist_ok=True)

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
