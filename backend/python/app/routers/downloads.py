from fastapi import APIRouter, Request
from pydantic import ValidationError

from app.shared.errors import raise_http_error, raise_validation_error
from app.shared.rate_limit import enforce_rate_limit_or_error
from app.schemas import (
    DownloadRequest,
    DownloadResponse,
    E2EEDownloadCompleteRequest,
    E2EEDownloadResponse,
)
from app.use_cases.downloads import (
    complete_client_side_e2ee_download_use_case,
    download_client_side_e2ee_use_case,
    download_use_case,
)

router = APIRouter()


@router.post("/v1/downloads/{download_id}", response_model=DownloadResponse)
def download(download_id: str, payload: dict, request: Request):
    enforce_rate_limit_or_error(
        request,
        "/v1/downloads",
        resource_key=f"download:{download_id}",
    )

    if "password" not in payload or not str(payload.get("password", "")).strip():
        raise_http_error(400, "password_required", "Password is required for download.")

    try:
        download_request = DownloadRequest.model_validate(payload)
    except ValidationError as exc:
        raise_validation_error(exc, "download")

    return download_use_case(download_id=download_id, password=download_request.password)


@router.post("/v1/e2ee/downloads/{download_id}", response_model=E2EEDownloadResponse)
def download_client_side_e2ee(download_id: str, request: Request):
    enforce_rate_limit_or_error(
        request,
        "/v1/e2ee/downloads",
        resource_key=f"e2ee-download:{download_id}",
    )
    return download_client_side_e2ee_use_case(download_id=download_id)


@router.post("/v1/e2ee/downloads/{download_id}/complete")
def complete_client_side_e2ee_download(download_id: str, payload: dict, request: Request):
    enforce_rate_limit_or_error(
        request,
        "/v1/e2ee/downloads/complete",
        resource_key=f"e2ee-complete:{download_id}",
    )

    try:
        complete_request = E2EEDownloadCompleteRequest.model_validate(payload)
    except ValidationError:
        raise_http_error(400, "invalid_payload", "Request payload is invalid JSON.")

    return complete_client_side_e2ee_download_use_case(
        download_id=download_id,
        delete_token=complete_request.delete_token,
    )
