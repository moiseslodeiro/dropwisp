from fastapi import APIRouter, File, Form, Request, UploadFile
from pydantic import ValidationError

from app.config import settings
from app.shared import rate_limit
from app.shared.errors import raise_http_error, raise_validation_error
from app.schemas import CreateUploadRequest, CreateUploadResponse, E2EEUploadRequest
from app.use_cases.uploads import (
    create_client_side_e2ee_upload_use_case,
    create_local_poc_upload_use_case,
    create_upload_stub_use_case,
)

router = APIRouter()


def _request_base_url(request: Request) -> str:
    configured = settings.frontend_base_url.strip()
    if configured:
        return configured.rstrip("/")
    return str(request.base_url).rstrip("/")


@router.post("/v1/uploads", response_model=CreateUploadResponse, status_code=202)
def create_upload(payload: dict, request: Request):
    rate_limit.enforce_rate_limit_or_error(
        request,
        "/v1/uploads",
        endpoint_max_attempts=rate_limit.UPLOAD_RATE_LIMIT_MAX_ATTEMPTS,
    )

    if "password" not in payload or not str(payload.get("password", "")).strip():
        raise_http_error(400, "password_required", "Password is required for upload.")

    try:
        create_request = CreateUploadRequest.model_validate(payload)
    except ValidationError as exc:
        raise_validation_error(exc, "upload")

    return create_upload_stub_use_case(create_request)


@router.post("/v1/poc/uploads", response_model=CreateUploadResponse, status_code=202)
async def create_local_poc_upload(
    request: Request,
    upload_file: UploadFile = File(...),
    password: str = Form(...),
    retention_minutes: int = Form(...),
    delete_when_downloaded: bool = Form(default=False),
    file_name: str | None = Form(default=None),
):
    rate_limit.enforce_rate_limit_or_error(
        request,
        "/v1/poc/uploads",
        endpoint_max_attempts=rate_limit.UPLOAD_RATE_LIMIT_MAX_ATTEMPTS,
    )

    file_bytes = await upload_file.read()
    return create_local_poc_upload_use_case(
        upload_file_bytes=file_bytes,
        upload_file_content_type=upload_file.content_type,
        password=password,
        retention_minutes=retention_minutes,
        delete_when_downloaded=delete_when_downloaded,
        file_name=(file_name or upload_file.filename or ""),
        request_base_url=_request_base_url(request),
    )


@router.post("/v1/e2ee/uploads", response_model=CreateUploadResponse, status_code=202)
def create_client_side_e2ee_upload(payload: dict, request: Request):
    rate_limit.enforce_rate_limit_or_error(
        request,
        "/v1/e2ee/uploads",
        endpoint_max_attempts=rate_limit.UPLOAD_RATE_LIMIT_MAX_ATTEMPTS,
    )

    try:
        e2ee_request = E2EEUploadRequest.model_validate(payload)
    except ValidationError as exc:
        raise_validation_error(exc, "upload")

    return create_client_side_e2ee_upload_use_case(e2ee_request, _request_base_url(request))


@router.post("/v1/uploads/{upload_id}/chunks", status_code=202)
def upload_chunk(upload_id: str) -> dict[str, str]:
    return {"status": "chunk accepted", "upload_id": upload_id}


@router.post("/v1/uploads/{upload_id}/complete")
def complete_upload(upload_id: str) -> dict[str, str]:
    return {"status": "upload completed", "upload_id": upload_id}
