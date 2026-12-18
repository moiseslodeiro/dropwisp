# Dropwisp Frontend

Preact + TypeScript web client for Dropwisp.

## Stack

- Vite
- TypeScript
- Preact
- Tailwind CSS + daisyUI
- Vitest + Testing Library

## Prerequisites

- Node.js 20+

## Install

```bash
npm install
```

## Run (dev)

```bash
npm run dev
```

By default, Vite proxies API requests to `http://127.0.0.1:8080`.

Supported proxied paths:

- `/v1`
- `/healthz`
- `/readyz`

Optional env vars:

- `BACKEND_URL` (used by Vite proxy in local dev)
- `VITE_API_BASE_URL` (explicit API base URL for runtime fetches)

> [!NOTE]
> Local frontend expects backend available on port 8080 unless you override `BACKEND_URL`.

## Build and preview

```bash
npm run build
npm run preview
```

## Legacy browsers

The Vite dev server only serves modern ES module scripts, so older browsers
(such as older Kindle experimental browsers) show a blank page there. Build and
serve the production bundle with legacy/nomodule chunks instead:

```bash
npm run legacy:serve   # builds, then previews on http://0.0.0.0:5174
```

Stop the dev server first if it is already using port 5174.

Browsers without modern CSS support (`@layer`, `oklch`, `color-mix`) also load
`public/legacy.css` automatically as a simple fallback theme, and the header
logo switches to a CSS/text mark instead of the SVG image.

## Tests

```bash
npm test
```

## Bundle size

```bash
npm run size
```

Writes/updates report in [docs/frontend-bundle-size.md](../docs/frontend-bundle-size.md).

## Functional notes

- Uploads require a password of at least 8 characters; downloads accept any
  non-empty password so links created before the policy change still work.
- Retention and file-size limits are read from `GET /v1/config` at load time, so
  the form matches the deployed backend; if the request fails, it falls back to
  1–1440 minutes and 50 MB.
- If the API is served from a different origin than the frontend, set
  `CORS_ALLOW_ORIGINS` on the backend to the exact frontend origin.
- Download route is `/d/<short-id>`.
- Share URLs built after upload use the requested host (the dev proxy keeps the
  incoming `Host` header) unless the backend sets `FRONTEND_BASE_URL`.
- Supports two encryption modes from UI:
  - Client-side E2EE (recommended when Web Crypto is available)
  - Server-side encryption (selected by default, with an upfront warning, when
    the device cannot encrypt client-side, e.g. over plain HTTP on a LAN IP)
- Supports optional delete-after-download behavior.

## Frontend architecture (modular monolith)

- Entry facade: `src/App.tsx`
- Upload feature module: `src/features/upload/UploadApp.tsx`
- Download feature module: `src/features/download/DownloadPage.tsx`
- Backward-compatible page facade: `src/pages/DownloadPage.tsx`
- Upload flow hook: `src/features/upload/hooks/useUploadFlow.ts`
- Download flow hook: `src/features/download/hooks/useDownloadFlow.ts`
- Shared UI components: `src/features/shared/components/*`
  - `InfoDisclaimer.tsx`
  - `StatusBanner.tsx`
  - `ProgressBanner.tsx`
  - `FeaturePageLayout.tsx`
- Upload view components: `src/features/upload/components/*`
  - `UploadFeedback.tsx`
  - `UploadFields.tsx`
  - `UploadAdvancedOptions.tsx`
  - `ServerStatusCard.tsx`
  - `UploadQuickNotes.tsx`
  - `UploadSelectionSummary.tsx`
- Download view components: `src/features/download/components/*`
  - `DownloadCredentialsForm.tsx`
  - `DownloadFeedback.tsx`
- Shared API client utilities: `src/api/client.ts`
- Crypto and worker helpers: `src/crypto/*`, `src/workers/*`

Current phase keeps behavior unchanged and extracts upload and download flows into dedicated feature modules with isolated hooks and presentational components.

## Navigation

- Main project guide: [README.md](../README.md)
- Backend API guide: [backend/python/README.md](../backend/python/README.md)
- Infra guide: [infra/README.md](../infra/README.md)

## Related docs

- [Password download flow](../docs/password-download-flow.md)
- [API contract](../docs/api-contract.md)
- [Verification checklist](../docs/verification-checklist.md)
