from fastapi import APIRouter

from app.routers.config import router as config_router
from app.routers.downloads import router as downloads_router
from app.routers.health import router as health_router
from app.routers.internal import router as internal_router
from app.routers.uploads import router as uploads_router
from app.shared.rate_limit import _rate_limit_buckets, _rate_limit_lock

router = APIRouter()
router.include_router(health_router)
router.include_router(config_router)
router.include_router(uploads_router)
router.include_router(downloads_router)
router.include_router(internal_router)

# Backward-compatible exports for existing tests.
__all__ = ["router", "_rate_limit_lock", "_rate_limit_buckets"]
