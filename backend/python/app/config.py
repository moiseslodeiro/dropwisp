from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "dev"
    host: str = "0.0.0.0"
    port: int = 8080
    shortcode_length: int = 6
    min_retention_minutes: int = 10
    min_retention_minutes_dev: int = 1
    max_retention_minutes: int = 24 * 60
    max_file_size_mb: int = 50
    # 0 means "derive from max_file_size_mb" (base64 inflation + multipart overhead).
    max_request_body_mb: int = 0
    # Only enable this when the app is behind a trusted proxy (e.g. Cloud Run),
    # because it trusts the last X-Forwarded-For value for client IP detection.
    rate_limit_trust_proxy_headers: bool = False
    # "memory" is per-instance; "redis" shares counters across instances.
    rate_limit_backend: Literal["memory", "redis"] = "memory"
    # Redis/Valkey URL, e.g. rediss://default:password@host:6379/0. Never logged.
    rate_limit_redis_url: str = ""
    rate_limit_redis_timeout_seconds: float = 0.5
    # Storage: "local" uses the filesystem under tmp/; "gcs" uses Google Cloud Storage.
    storage_backend: Literal["local", "gcs"] = "local"
    chunk_bucket: str = ""
    # Optional public base URL for share links (e.g. https://app.example.com).
    # Leave empty to derive it from the incoming request host (for example a LAN IP).
    frontend_base_url: str = ""
    # Comma-separated exact origins allowed to call the API from a browser.
    # Empty keeps the default same-origin-only behavior (no CORS headers).
    cors_allow_origins: str = ""
    # Shared secret required by /internal/cleanup requests.
    internal_cleanup_token: str = ""

    model_config = SettingsConfigDict(env_prefix="", extra="ignore")

    def allowed_cors_origins(self) -> list[str]:
        origins = [
            origin.strip().rstrip("/")
            for origin in self.cors_allow_origins.split(",")
            if origin.strip()
        ]
        return list(dict.fromkeys(origins))

    def request_body_limit_bytes(self) -> int:
        if self.max_request_body_mb > 0:
            return self.max_request_body_mb * 1024 * 1024
        # Base64 expands binary data by ~4/3. Add 2 MiB for JSON/multipart overhead.
        return int(self.max_file_size_mb * 1024 * 1024 * 4 / 3) + 2 * 1024 * 1024


settings = Settings()
