from __future__ import annotations

import pytest

from app.config import settings
from app.shared import rate_limit
from app.storage_adapters import local


@pytest.fixture(autouse=True)
def _isolated_runtime(tmp_path, monkeypatch):
    """Keep tests off the developer's real local storage.

    Every test gets a private storage root, and rate-limit buckets are reset so
    failures cannot leak between tests.
    """
    monkeypatch.setattr(settings, "storage_backend", "local")
    monkeypatch.setattr(local, "local_root", lambda: tmp_path)

    with rate_limit._rate_limit_lock:
        rate_limit._rate_limit_buckets.clear()

    yield

    rate_limit.reset_redis_client()
