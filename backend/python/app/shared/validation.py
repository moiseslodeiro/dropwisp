from pathlib import Path

from app.config import settings
from app.shared.errors import raise_http_error

DANGEROUS_EXTENSIONS = {
    "exe", "bat", "cmd", "com", "scr", "msi", "dmg", "app", "deb", "rpm",
    "sh", "bash", "ksh", "csh", "run", "bin", "vbs", "vbe", "js", "jse",
    "wsf", "wsh", "msh", "msh1", "msh2", "mshxml", "msh1xml", "msh2xml",
    "ps1", "ps2", "psc1", "psc2", "jar",
}


def min_retention_minutes() -> int:
    if settings.app_env == "dev":
        return settings.min_retention_minutes_dev
    return settings.min_retention_minutes


def validate_retention_or_error(retention_minutes: int) -> None:
    min_minutes = min_retention_minutes()
    max_minutes = settings.max_retention_minutes
    if retention_minutes < min_minutes or retention_minutes > max_minutes:
        raise_http_error(
            400,
            "retention_invalid",
            f"Retention must be between {min_minutes} and {max_minutes} minutes.",
        )


def validate_file_extension_or_error(file_name: str) -> None:
    suffix = Path(file_name).suffix.lstrip(".").lower()
    if suffix in DANGEROUS_EXTENSIONS:
        raise_http_error(
            415,
            "file_type_not_allowed",
            f"File type '.{suffix}' is not allowed for security reasons.",
        )
