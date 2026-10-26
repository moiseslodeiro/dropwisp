import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import HTTPException, RequestValidationError
from fastapi.responses import JSONResponse

from app.config import settings
from app.middleware import BodySizeLimitMiddleware, RequestBodyTooLarge, SecurityHeadersMiddleware
from app.routers.api import router

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logger = logging.getLogger("temp_share.api")

is_dev = settings.app_env == "dev"

app = FastAPI(
    title="temp-share-api",
    docs_url="/docs" if is_dev else None,
    redoc_url="/redoc" if is_dev else None,
    openapi_url="/openapi.json" if is_dev else None,
)
app.include_router(router)

# Added first so it sits inside the security-headers middleware.
app.add_middleware(BodySizeLimitMiddleware, max_body_bytes=settings.request_body_limit_bytes)
app.add_middleware(
    SecurityHeadersMiddleware,
    enable_hsts=not is_dev,
    enable_csp=not is_dev,
)


@app.exception_handler(RequestBodyTooLarge)
async def request_body_too_large_handler(_: Request, __: RequestBodyTooLarge):
    return JSONResponse(
        status_code=413,
        content={
            "error": {
                "code": "request_too_large",
                "message": "Request body is too large.",
            }
        },
    )


@app.exception_handler(RequestValidationError)
async def request_validation_exception_handler(request: Request, exc: RequestValidationError):
    logger.info("request_validation_failed path=%s errors=%s", request.url.path, len(exc.errors()))
    return JSONResponse(
        status_code=400,
        content={
            "error": {
                "code": "invalid_payload",
                "message": "Request payload is invalid.",
            }
        },
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    detail = exc.detail
    if isinstance(detail, dict) and "error" in detail:
        code = str((detail.get("error") or {}).get("code") or "http_error")
    else:
        detail = {"error": {"code": "http_error", "message": str(detail)}}
        code = "http_error"

    if exc.status_code in (401, 403, 429):
        logger.warning("request_rejected status=%s code=%s path=%s", exc.status_code, code, request.url.path)

    return JSONResponse(status_code=exc.status_code, content=detail, headers=exc.headers)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("unhandled_error path=%s", request.url.path)
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "internal_error", "message": "Unexpected server error."}},
    )
