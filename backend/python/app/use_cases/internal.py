from datetime import datetime, timezone

import app.storage as storage
from app.shared.storage_metadata import cleanup_upload_chunks_best_effort


def cleanup_expired_uploads_use_case() -> dict[str, int]:
    now = datetime.now(timezone.utc)
    deleted = 0
    errors = 0

    for upload_id in storage.list_manifest_ids():
        try:
            metadata = storage.read_manifest(upload_id)
            expires_at = datetime.fromisoformat(metadata["expires_at"])
            if expires_at >= now:
                continue

            cleanup_upload_chunks_best_effort(metadata)
            storage.delete_manifest(upload_id)
            deleted += 1
        except Exception:  # noqa: BLE001
            errors += 1

    return {"deleted": deleted, "errors": errors}
