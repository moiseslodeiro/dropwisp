import secrets

from app.config import settings
import app.storage as storage

BASE62_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
FALLBACK_FRONTEND_BASE_URL = "http://localhost:5173"


def generate_shortcode(length: int | None = None) -> str:
    shortcode_length = length or settings.shortcode_length
    shortcode_length = max(4, min(shortcode_length, 16))
    return "".join(secrets.choice(BASE62_ALPHABET) for _ in range(shortcode_length))


def default_short_url(upload_id: str, request_base_url: str = "") -> str:
    base_url = (
        settings.frontend_base_url.strip()
        or request_base_url.strip()
        or FALLBACK_FRONTEND_BASE_URL
    ).rstrip("/")
    return f"{base_url}/d/{upload_id}"


def metadata_exists(upload_id: str) -> bool:
    return storage.manifest_exists(upload_id)


def make_upload_id() -> str:
    upload_id = generate_shortcode()
    while metadata_exists(upload_id):
        upload_id = generate_shortcode()
    return upload_id
