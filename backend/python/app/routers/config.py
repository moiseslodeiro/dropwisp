from fastapi import APIRouter

from app.config import settings
from app.schemas import UploadConfigResponse
from app.shared.validation import min_retention_minutes

router = APIRouter()


@router.get("/v1/config", response_model=UploadConfigResponse)
def upload_config() -> UploadConfigResponse:
    """Expose the active upload limits so the UI stays aligned with the backend."""
    return UploadConfigResponse(
        min_retention_minutes=min_retention_minutes(),
        max_retention_minutes=settings.max_retention_minutes,
        max_file_size_mb=settings.max_file_size_mb,
    )
