import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.config import settings
from app.routers import api as api_router
from app.shared import rate_limit


class FakeRedis:
    """Minimal Redis stand-in implementing the INCR+EXPIRE Lua script."""

    def __init__(self) -> None:
        self.counters: dict[str, int] = {}
        self.fail = False

    def eval(self, script: str, numkeys: int, key: str, ttl: int) -> int:
        if self.fail:
            raise RuntimeError("redis unavailable")
        self.counters[key] = self.counters.get(key, 0) + 1
        return self.counters[key]


def _request(client_host: str = "203.0.113.5") -> Request:
    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/test",
            "raw_path": b"/test",
            "query_string": b"",
            "headers": [],
            "client": (client_host, 1234),
            "server": ("testserver", 80),
            "scheme": "http",
            "http_version": "1.1",
            "root_path": "",
        }
    )


def _reset_rate_limit_state() -> None:
    with api_router._rate_limit_lock:
        api_router._rate_limit_buckets.clear()
    rate_limit.reset_redis_client()


def _set_backend(backend: str, url: str) -> tuple[str, str]:
    original = (settings.rate_limit_backend, settings.rate_limit_redis_url)
    settings.rate_limit_backend = backend
    settings.rate_limit_redis_url = url
    _reset_rate_limit_state()
    return original


def _restore_backend(original: tuple[str, str]) -> None:
    settings.rate_limit_backend, settings.rate_limit_redis_url = original
    _reset_rate_limit_state()


def test_redis_backend_shares_counters_between_requests(monkeypatch):
    fake = FakeRedis()
    monkeypatch.setattr(rate_limit, "_get_redis_client", lambda: fake)
    original = _set_backend("redis", "redis://localhost:6379/0")

    try:
        rate_limit.enforce_rate_limit_or_error(_request(), "/redis-test", endpoint_max_attempts=1)

        # A second request (potentially served by another instance) sees the
        # shared counter and is rejected.
        with pytest.raises(HTTPException) as exc:
            rate_limit.enforce_rate_limit_or_error(_request(), "/redis-test", endpoint_max_attempts=1)

        assert exc.value.status_code == 429
        assert exc.value.detail["error"]["code"] == "rate_limit_exceeded"
        assert int(exc.value.headers["Retry-After"]) >= 1
    finally:
        _restore_backend(original)


def test_redis_failure_falls_back_to_in_memory_limiter(monkeypatch):
    fake = FakeRedis()
    fake.fail = True
    monkeypatch.setattr(rate_limit, "_get_redis_client", lambda: fake)
    original = _set_backend("redis", "redis://localhost:6379/0")

    try:
        rate_limit.enforce_rate_limit_or_error(_request(), "/redis-fallback", endpoint_max_attempts=1)

        with pytest.raises(HTTPException) as exc:
            rate_limit.enforce_rate_limit_or_error(_request(), "/redis-fallback", endpoint_max_attempts=1)

        assert exc.value.status_code == 429
        with api_router._rate_limit_lock:
            assert any("redis-fallback" in key for key in api_router._rate_limit_buckets)
    finally:
        _restore_backend(original)


def test_redis_backend_without_url_uses_memory():
    original = _set_backend("redis", "")

    try:
        rate_limit.enforce_rate_limit_or_error(_request(), "/redis-no-url", endpoint_max_attempts=1)
        with pytest.raises(HTTPException) as exc:
            rate_limit.enforce_rate_limit_or_error(_request(), "/redis-no-url", endpoint_max_attempts=1)
        assert exc.value.status_code == 429
    finally:
        _restore_backend(original)


def test_memory_backend_never_contacts_redis(monkeypatch):
    def fail_if_called():
        raise AssertionError("Redis must not be used when the memory backend is selected")

    monkeypatch.setattr(rate_limit, "_get_redis_client", fail_if_called)
    original = _set_backend("memory", "redis://localhost:6379/0")

    try:
        rate_limit.enforce_rate_limit_or_error(_request(), "/memory-test", endpoint_max_attempts=2)
    finally:
        _restore_backend(original)
