from fastapi import APIRouter

from app.config import settings

router = APIRouter()


@router.get("/healthz")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "temp-share-api"}


@router.get("/readyz")
def ready() -> dict[str, str]:
    return {"status": "ready", "env": settings.app_env}
