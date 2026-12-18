# API Contract (Chunk-Oriented)

Base path: `/v1`

## Endpoints

- `GET /v1/config`
  - Purpose: expose the active upload limits so the client UI matches backend validation.
  - Response: `200 OK` with `min_retention_minutes`, `max_retention_minutes`, `max_file_size_mb`.
  - `min_retention_minutes` depends on the environment (1 in dev, 10 in prod by default).

- `POST /v1/uploads`
  - Purpose: contract-preserving upload-init endpoint used by tests and compatibility checks.
  - Body: `fileName`, `retentionMinutes`, mandatory `password`, optional flags.
  - Response: `202 Accepted` with `upload_id`, `short_url`, `chunk_strategy`.
  - Validation errors:
    - `400` with `{ error: { code: "password_required", message: "..." } }`
    - `400` with `{ error: { code: "password_too_short", message: "..." } }`
    - `password` must contain at least 8 characters.

- `POST /v1/poc/uploads`
  - Purpose: upload binary payload for server-side encryption flow.
  - Body: `multipart/form-data`.
  - Required form fields:
    - `upload_file` (binary file)
    - `password`
    - `retention_minutes`
  - Optional form fields:
    - `delete_when_downloaded`
    - `file_name` (if omitted, backend uses uploaded file name)
  - Response: `202 Accepted`.
  - Validation errors include:
    - `400 password_too_short` (`password` must contain at least 8 characters)
    - `400 retention_invalid`
    - `413 file_too_large`
    - `415 file_type_not_allowed`
  - `short_url` uses `FRONTEND_BASE_URL` when configured; otherwise it uses the
    host of the incoming request.

- `POST /v1/e2ee/uploads`
  - Purpose: create client-side end-to-end encrypted upload (ciphertext generated in browser).
  - Body: encrypted payload metadata (`kdf`, `enc`, `file_name_enc`), retention and flags.
  - The password never reaches the server; the client enforces the 8-character minimum before encrypting.
  - When `delete_when_downloaded=true`, the client must also send:
    - `delete_token_hash`: SHA-256 hex digest of a client-generated deletion token.
    - `delete_token_enc`: the deletion token encrypted with the file key.
  - Response: `202 Accepted`.
  - Validation errors include `400 invalid_payload` for malformed or missing deletion-token metadata.

- `POST /v1/downloads/{id}`
  - Purpose: download and decrypt server-side encrypted payload using password.
  - Body: mandatory `password`.
  - Response: `200 OK` with encoded payload and metadata (`file_name`, `content_type`, `expires_at`).
  - Validation errors:
    - `400` with `{ error: { code: "password_required", message: "..." } }`
    - `401` with `{ error: { code: "invalid_credentials", message: "..." } }` for a wrong password **or** a missing/expired link.
      Both cases return the same response so the endpoint cannot be used to enumerate valid upload ids.
    - `429` with `Retry-After` when the rate limit is exceeded.
  - Downloads accept passwords shorter than 8 characters so links created before the
    upload policy change remain accessible; the minimum only applies to new uploads.

- `POST /v1/e2ee/downloads/{id}`
  - Purpose: fetch client-side encrypted payload metadata and ciphertext.
  - Response: `200 OK` with `kdf`, `enc`, `file_name_enc`, and optional `delete_token_enc`.
  - `delete_token_enc` is encrypted with the file key; the server never returns the plaintext deletion token.
  - Validation errors:
    - `404` with `{ error: { code: "link_not_found_or_expired", message: "..." } }`
    - `429` with `Retry-After` when the rate limit is exceeded.

- `POST /v1/e2ee/downloads/{id}/complete`
  - Purpose: finalize E2EE download and delete data when single-use mode is enabled.
  - Body: `delete_token` (plaintext, after client-side decryption of `delete_token_enc`).
  - Response: `200 OK` (`deleted` or `noop`).
  - `401 delete_token_invalid` when the token does not match or the manifest predates hashed tokens.

- `GET /healthz`
  - Purpose: liveness check.

- `GET /readyz`
  - Purpose: readiness check for Cloud Run and rollouts.

- `POST /internal/cleanup`
  - Purpose: cleanup expired manifests/chunks (Cloud Scheduler target).
  - Response: `200 OK` with deleted/error counters.

## Notes

- Frontend tries E2EE download first, then falls back to `/v1/downloads/{id}` for server-side flow.
- Password verification occurs before payload reconstruction on server-side downloads.
- Download UX uses dedicated route `/d/<short-id>` and enforces minimum password policy.
