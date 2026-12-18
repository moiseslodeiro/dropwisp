# Dropwisp Backend (Python)

FastAPI service for uploads, downloads, encryption flows, and cleanup.

## Stack

- Python 3.12
- FastAPI + Uvicorn
- Pydantic / pydantic-settings
- cryptography

## Prerequisites

- Python 3.12+

## Install and run locally

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python run.py
```

Default local settings:

- `APP_ENV=dev`
- `HOST=0.0.0.0`
- `PORT=8080`
- `STORAGE_BACKEND=local`
- `FRONTEND_BASE_URL` unset (share URLs use the incoming request host)

## Environment variables

- `APP_ENV`
- `HOST`
- `PORT`
- `STORAGE_BACKEND` (`local` or `gcs`)
- `CHUNK_BUCKET` (required when `STORAGE_BACKEND=gcs`)
- `FRONTEND_BASE_URL` (optional public base URL for share links; leave empty to derive the URL from the incoming request host, e.g. a LAN IP)
- `SHORTCODE_LENGTH`
- `MAX_FILE_SIZE_MB`
- `MAX_REQUEST_BODY_MB` (0 derives the HTTP body limit from `MAX_FILE_SIZE_MB`)
- `RATE_LIMIT_TRUST_PROXY_HEADERS` (set to `true` only behind a trusted proxy such as Cloud Run)
- `RATE_LIMIT_BACKEND` (`memory` by default; set to `redis` for a distributed limiter)
- `RATE_LIMIT_REDIS_URL` (Redis/Valkey URL; required when `RATE_LIMIT_BACKEND=redis`)
- `RATE_LIMIT_REDIS_TIMEOUT_SECONDS` (default: `0.5`)
- `CORS_ALLOW_ORIGINS` (comma-separated exact browser origins; empty by default so the API stays same-origin only)
- `MIN_RETENTION_MINUTES`
- `MAX_RETENTION_MINUTES`
- `INTERNAL_CLEANUP_TOKEN` (required to authorize `POST /internal/cleanup`)

## Security notes

- The API sends `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS (outside dev), and `Cache-Control: no-store`.
- Swagger/OpenAPI endpoints are disabled outside `APP_ENV=dev`.
- Request bodies are capped before parsing; oversized requests return `413 request_too_large`.
- Rate limits are applied per client IP per endpoint and per resource (upload id),
  with bounded in-memory buckets and a `Retry-After` header on `429` responses.
  Set `RATE_LIMIT_BACKEND=redis` (plus `RATE_LIMIT_REDIS_URL`) to share counters
  across Cloud Run instances; if Redis is unreachable the service falls back to
  per-instance memory buckets instead of failing downloads.
- In production (`APP_ENV!=dev`), `X-Forwarded-For` should only be trusted when the
  service runs behind a proxy that appends the real client IP (Cloud Run does).
- Share links use `FRONTEND_BASE_URL` when set; when it is empty, `short_url` is
  built from the incoming request host and port (for example a LAN IP).
- E2EE single-use deletion uses a client-generated token: the server stores only its
  SHA-256 hash and an encrypted copy, and never exposes the plaintext token.
- New uploads require passwords of at least 8 characters. Downloads accept any
  non-empty password so older links keep working.
- `POST /v1/downloads/{id}` returns the same `401 invalid_credentials` response for
  wrong passwords and missing/expired links, preventing upload-id enumeration.

## Storage architecture

- Storage facade: `app/storage.py`
- Local adapter: `app/storage_adapters/local.py`
- GCS adapter: `app/storage_adapters/gcs.py`

`STORAGE_BACKEND` selects the adapter at runtime:

- `local` -> filesystem under `backend/tmp/{chunks,manifests}`
- `gcs` -> Google Cloud Storage bucket defined by `CHUNK_BUCKET`

If `STORAGE_BACKEND` has an unsupported value, backend startup/runtime now fails fast with a clear error.
Validation is enforced in settings parsing (`Literal["local", "gcs"]`) and guarded again in storage selection.

## API surface (high level)

- Health: `GET /healthz`, `GET /readyz`
- Active upload limits: `GET /v1/config`
- Server-side upload/download: `POST /v1/poc/uploads`, `POST /v1/downloads/{id}`
- Client-side E2EE upload/download: `POST /v1/e2ee/uploads`, `POST /v1/e2ee/downloads/{id}`
- Cleanup endpoint for scheduler: `POST /internal/cleanup`

### Endpoint behavior notes

- Download route in frontend: `/d/<short-id>`.
- Uploads require a password of at least 8 characters; downloads accept any non-empty
  password for compatibility with links created earlier.
- Downloads return `401 invalid_credentials` for both wrong passwords and
  missing/expired ids.
- Retention policy is environment-dependent (dev and prod differ).

## Run tests

```bash
pip install -r requirements-dev.txt
pytest
```

## Build container image

```bash
docker build -t dropwisp-api-python:local .
```

Run image locally:

```bash
docker run --rm -p 8080:8080 dropwisp-api-python:local
```

## Navigation

- Main project guide: [README.md](../../README.md)
- Frontend guide: [frontend/README.md](../../frontend/README.md)
- Infra guide: [infra/README.md](../../infra/README.md)

## Related docs

- [API contract](../../docs/api-contract.md)
- [Password download flow](../../docs/password-download-flow.md)
- [Deployment on GCP](../../docs/deployment-gcp.md)
