import secrets

from fastapi import Request

from app.config import settings
from app.shared.errors import raise_http_error


def require_cleanup_token_or_error(request: Request) -> None:
    expected_token = settings.internal_cleanup_token.strip()
    provided_token = request.headers.get("x-cleanup-token", "")

    if not expected_token:
        raise_http_error(503, "cleanup_not_configured", "Cleanup endpoint token is not configured.")

    if not provided_token or not secrets.compare_digest(expected_token, provided_token):
        raise_http_error(401, "cleanup_unauthorized", "Cleanup request is not authorized.")
