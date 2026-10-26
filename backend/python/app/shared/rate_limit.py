import logging
import math
from collections import OrderedDict, deque
from threading import Lock
from time import monotonic

from fastapi import Request

from app.config import settings
from app.shared.errors import raise_http_error

logger = logging.getLogger("temp_share.rate_limit")

RATE_LIMIT_WINDOW_SECONDS = 60
DOWNLOAD_RATE_LIMIT_MAX_ATTEMPTS = 10
ENDPOINT_RATE_LIMIT_MAX_ATTEMPTS = 60
UPLOAD_RATE_LIMIT_MAX_ATTEMPTS = 30
# Hard cap so a flood of unique IPs/ids cannot grow memory without bound.
RATE_LIMIT_MAX_BUCKETS = 10_000

REDIS_KEY_PREFIX = "tempshare:ratelimit"
# INCR is atomic; the TTL is only set when the counter is created.
_REDIS_INCR_SCRIPT = """
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return current
"""

_rate_limit_lock = Lock()
# Ordered by last use so pruning can evict the oldest buckets first.
_rate_limit_buckets: OrderedDict[str, deque[float]] = OrderedDict()

_redis_client_lock = Lock()
_redis_client = None
_redis_client_url = ""
_redis_last_error_log = 0.0
# After a failure, skip Redis for a short period to avoid a timeout on every
# request while the service is down.
_REDIS_FAILURE_COOLDOWN_SECONDS = 30
_redis_skip_until = 0.0


def client_ip(request: Request) -> str:
    """Return the client IP, trusting proxy headers only when explicitly enabled.

    Cloud Run appends the real client IP as the last X-Forwarded-For entry.
    Taking the first entry (as the previous implementation did) allows clients
    to spoof their identity and bypass rate limits.
    """
    if settings.rate_limit_trust_proxy_headers:
        forwarded_for = request.headers.get("x-forwarded-for", "")
        if forwarded_for:
            candidate = forwarded_for.split(",")[-1].strip()
            if candidate:
                return candidate

    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def _log_redis_warning(reason: str) -> None:
    global _redis_last_error_log
    now = monotonic()
    # Avoid flooding logs when Redis is down.
    if now - _redis_last_error_log >= 60:
        _redis_last_error_log = now
        logger.warning(
            "rate_limit_redis_unavailable reason=%s; falling back to in-memory buckets",
            reason,
        )


def _get_redis_client():
    """Return a cached Redis client, or None when Redis is not configured.

    The import is lazy so local development does not need a Redis server and a
    missing optional dependency degrades to the in-memory limiter.
    """
    global _redis_client, _redis_client_url

    url = settings.rate_limit_redis_url.strip()
    if not url:
        return None

    with _redis_client_lock:
        if _redis_client is not None and _redis_client_url == url:
            return _redis_client

        try:
            import redis
        except ImportError:
            _log_redis_warning("redis_package_not_installed")
            return None

        _redis_client = redis.Redis.from_url(
            url,
            socket_timeout=settings.rate_limit_redis_timeout_seconds,
            socket_connect_timeout=settings.rate_limit_redis_timeout_seconds,
            decode_responses=True,
        )
        _redis_client_url = url
        return _redis_client


def reset_redis_client() -> None:
    """Drop the cached client (used by tests and after config changes)."""
    global _redis_client, _redis_client_url, _redis_skip_until
    with _redis_client_lock:
        _redis_client = None
        _redis_client_url = ""
        _redis_skip_until = 0.0


def _prune_buckets_locked(now: float) -> None:
    """Drop stale and over-cap buckets. Called with the lock held."""
    while _rate_limit_buckets:
        oldest_key = next(iter(_rate_limit_buckets))
        bucket = _rate_limit_buckets[oldest_key]
        is_stale = not bucket or now - bucket[-1] >= RATE_LIMIT_WINDOW_SECONDS
        if not is_stale and len(_rate_limit_buckets) <= RATE_LIMIT_MAX_BUCKETS:
            break
        _rate_limit_buckets.popitem(last=False)


def _consume_bucket_locked(
    bucket_key: str,
    now: float,
    max_attempts: int,
) -> tuple[bool, int]:
    """Register one attempt in memory. Returns (allowed, retry_after_seconds)."""
    bucket = _rate_limit_buckets.get(bucket_key)
    if bucket is None:
        bucket = deque()
        _rate_limit_buckets[bucket_key] = bucket
    else:
        _rate_limit_buckets.move_to_end(bucket_key)

    while bucket and now - bucket[0] >= RATE_LIMIT_WINDOW_SECONDS:
        bucket.popleft()

    if len(bucket) >= max_attempts:
        retry_after = max(1, math.ceil(RATE_LIMIT_WINDOW_SECONDS - (now - bucket[0])))
        return False, retry_after

    bucket.append(now)
    _prune_buckets_locked(now)
    return True, 0


def _consume_redis(
    bucket_key: str,
    now: float,
    max_attempts: int,
) -> tuple[bool, int] | None:
    """Consume one attempt in Redis. Returns None when Redis is unavailable."""
    global _redis_skip_until

    if now < _redis_skip_until:
        return None

    client = _get_redis_client()
    if client is None:
        return None

    window_seconds = RATE_LIMIT_WINDOW_SECONDS
    window_id = int(now // window_seconds)
    retry_after = max(1, math.ceil(window_seconds - (now % window_seconds)))
    # Fixed window: counters reset with the window id, and the TTL only cleans up
    # keys that will never be read again.
    redis_key = f"{REDIS_KEY_PREFIX}:{window_id}:{bucket_key}"

    try:
        count = int(client.eval(_REDIS_INCR_SCRIPT, 1, redis_key, window_seconds + 1))
    except Exception as exc:  # noqa: BLE001 - any Redis/network error must not break requests
        _redis_skip_until = now + _REDIS_FAILURE_COOLDOWN_SECONDS
        _log_redis_warning(type(exc).__name__)
        return None

    if count > max_attempts:
        return False, retry_after
    return True, 0


def _consume(bucket_key: str, now: float, max_attempts: int) -> tuple[bool, int]:
    if settings.rate_limit_backend == "redis":
        result = _consume_redis(bucket_key, now, max_attempts)
        if result is not None:
            return result
        # Fail open to the local limiter: a Redis outage must not take down
        # downloads, and each instance still enforces its own limit.

    with _rate_limit_lock:
        _prune_buckets_locked(now)
        return _consume_bucket_locked(bucket_key, now, max_attempts)


def _raise_rate_limit_error(retry_after: int) -> None:
    raise_http_error(
        429,
        "rate_limit_exceeded",
        f"Too many requests. Try again in {retry_after} seconds.",
        headers={"Retry-After": str(retry_after)},
    )


def enforce_rate_limit_or_error(
    request: Request,
    route_key: str,
    *,
    resource_key: str | None = None,
    endpoint_max_attempts: int | None = None,
    resource_max_attempts: int | None = None,
) -> None:
    """Apply an endpoint-wide per-IP limit plus an optional per-resource limit.

    The endpoint bucket stops a single client from hammering a route while the
    resource bucket prevents distributed guessing against one upload id.
    When ``RATE_LIMIT_BACKEND=redis`` the counters are shared by every instance.
    """
    ip = client_ip(request)
    now = monotonic()
    endpoint_limit = endpoint_max_attempts or ENDPOINT_RATE_LIMIT_MAX_ATTEMPTS
    resource_limit = resource_max_attempts or DOWNLOAD_RATE_LIMIT_MAX_ATTEMPTS

    endpoint_key = f"endpoint:{ip}:{route_key}"
    allowed, retry_after = _consume(endpoint_key, now, endpoint_limit)
    if not allowed:
        _raise_rate_limit_error(retry_after)

    if resource_key:
        resource_bucket_key = f"resource:{route_key}:{resource_key}"
        allowed, retry_after = _consume(resource_bucket_key, now, resource_limit)
        if not allowed:
            _raise_rate_limit_error(retry_after)
