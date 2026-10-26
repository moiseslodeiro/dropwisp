# Password-Gated Download Flow

## Upload flow

1. User selects file.
2. User sets retention (dev: 1..1440 minutes, prod: 10..1440 minutes).
3. User must provide a password of at least 8 characters.
4. Frontend and backend reject shorter passwords for new uploads.
5. Frontend sends upload-init payload including password.

## Download flow

1. User opens short URL route `/d/<short-id>`.
2. Download page asks for the required password.
3. Download page only requires a non-empty password, so links created before
   the 8-character policy remain accessible.
4. Frontend calls `POST /v1/downloads/{id}` with password.
5. UI handles structured API errors:
   - `password_required`
   - `invalid_credentials` (wrong password or missing/expired link)
   - `rate_limit_exceeded`

## UX messages

- Missing password: prompt user to provide password.
- Invalid password or unavailable link: show a single message explaining that the
  link is invalid, expired, or the password is incorrect. Keeping these cases
  indistinguishable prevents upload-id enumeration.
- Rate limited: ask the user to wait and retry after the `Retry-After` interval.
