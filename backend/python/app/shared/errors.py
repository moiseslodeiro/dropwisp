from fastapi import HTTPException
from pydantic import ValidationError

from app.schemas import ApiErrorBody, ApiErrorResponse, MIN_PASSWORD_LENGTH

MSG_LINK_NOT_FOUND_OR_EXPIRED = "Download link is expired or not found."
MSG_MANIFEST_INVALID = "Stored metadata is invalid or corrupted."
MSG_INVALID_CREDENTIALS = "Link is invalid, expired, or the password is incorrect."


def raise_http_error(status: int, code: str, message: str, headers: dict[str, str] | None = None) -> None:
    raise HTTPException(
        status_code=status,
        detail=ApiErrorResponse(error=ApiErrorBody(code=code, message=message)).model_dump(),
        headers=headers,
    )


def raise_validation_error(exc: ValidationError, operation: str) -> None:
    for error in exc.errors():
        field_name = error.get("loc", [None])[-1]
        error_type = error.get("type", "")

        if field_name != "password":
            continue

        if error_type == "missing":
            raise_http_error(400, "password_required", f"Password is required for {operation}.")

        if error_type == "string_too_short":
            raise_http_error(
                400,
                "password_too_short",
                f"Password must contain at least {MIN_PASSWORD_LENGTH} characters.",
            )

    raise_http_error(400, "invalid_payload", "Request payload is invalid JSON.")


def raise_link_not_found_or_expired() -> None:
    raise_http_error(404, "link_not_found_or_expired", MSG_LINK_NOT_FOUND_OR_EXPIRED)


def raise_invalid_credentials() -> None:
    """Single response for wrong passwords and missing/expired links.

    Keeping both cases indistinguishable prevents attackers from enumerating
    valid upload ids without knowing their password.
    """
    raise_http_error(401, "invalid_credentials", MSG_INVALID_CREDENTIALS)


def raise_manifest_invalid() -> None:
    raise_http_error(400, "manifest_invalid", MSG_MANIFEST_INVALID)
