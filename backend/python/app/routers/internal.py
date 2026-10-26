from fastapi import APIRouter, Request

from app.shared.security import require_cleanup_token_or_error
from app.use_cases.internal import cleanup_expired_uploads_use_case

router = APIRouter()


@router.post("/internal/cleanup")
def run_cleanup(request: Request) -> dict:
    """Delete manifests and chunks that have passed their expiry.

    Called by Cloud Scheduler on a schedule.

    Requests must include the shared cleanup token via X-Cleanup-Token.
    """
    require_cleanup_token_or_error(request)
    return cleanup_expired_uploads_use_case()
