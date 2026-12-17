# Architecture Decision Record

## Repository structure

- `frontend/`: Vite + TypeScript + Preact + Tailwind + daisyUI
- `backend/python/`: Python FastAPI runtime for production
- `backend/tmp/`: Local temporary storage used in development mode
- `infra/terraform/`: GCP infrastructure as code
- `docs/`: deployment, API contract, troubleshooting, verification

## Naming conventions

- Directories: `kebab-case`
- Terraform module names: `snake_case`
- Environment folders: `dev`, `prod`
- API routes: versioned (`/v1/...`)

## Frontend stack decision

- Runtime: Preact (lightweight)
- Build tool: Vite
- Styling: Tailwind CSS + daisyUI
- UX scope: one-page minimal UI (logo, file selector, retention input, primary upload CTA)

## Frontend architecture (modular monolith)

- Entry facade: `frontend/src/App.tsx`
- Feature modules:
  - Upload: `frontend/src/features/upload/UploadApp.tsx`
  - Download: `frontend/src/features/download/DownloadPage.tsx`
- Feature hooks:
  - Upload state/actions: `frontend/src/features/upload/hooks/useUploadFlow.ts`
  - Download state/actions: `frontend/src/features/download/hooks/useDownloadFlow.ts`
- Shared presentation components:
  - `frontend/src/features/shared/components/InfoDisclaimer.tsx`
  - `frontend/src/features/shared/components/StatusBanner.tsx`
  - `frontend/src/features/shared/components/ProgressBanner.tsx`
  - `frontend/src/features/shared/components/FeaturePageLayout.tsx`
- Upload presentation components:
  - `frontend/src/features/upload/components/UploadFeedback.tsx`
  - `frontend/src/features/upload/components/UploadFields.tsx`
  - `frontend/src/features/upload/components/UploadAdvancedOptions.tsx`
  - `frontend/src/features/upload/components/ServerStatusCard.tsx`
  - `frontend/src/features/upload/components/UploadQuickNotes.tsx`
  - `frontend/src/features/upload/components/UploadSelectionSummary.tsx`
- Download presentation components:
  - `frontend/src/features/download/components/DownloadCredentialsForm.tsx`
  - `frontend/src/features/download/components/DownloadFeedback.tsx`
- Compatibility facades:
  - `frontend/src/pages/DownloadPage.tsx` re-exports the download feature
- Shared utilities:
  - API client: `frontend/src/api/client.ts`
  - Crypto and workers: `frontend/src/crypto/*`, `frontend/src/workers/*`

Dependency direction:

- Feature modules can depend on shared utilities.
- Entry/pages facades should remain thin wrappers that delegate to feature modules.

## Backend stack decision

- Primary runtime: Python FastAPI + Uvicorn
- Historical rollback note: a legacy Go image may still exist outside this repo, but the active codebase is Python.

## Backend architecture (modular monolith)

- Architectural style: modular monolith
- HTTP entrypoints (adapters): `backend/python/app/routers/*.py`
- Application layer (use cases): `backend/python/app/use_cases/*.py`
- Infrastructure adapters:
  - Selector facade: `backend/python/app/storage.py`
  - Local filesystem adapter: `backend/python/app/storage_adapters/local.py`
  - Google Cloud Storage adapter: `backend/python/app/storage_adapters/gcs.py`
- Shared cross-cutting helpers: `backend/python/app/shared/*.py`

Dependency direction:

- `routers` can depend on `use_cases` and shared helpers.
- `use_cases` can depend on domain/infrastructure helpers, but must not depend on FastAPI.
- `use_cases` must not import other `use_cases` modules.
- `routers` (except intentional shared helpers) should not access storage directly.

Enforcement:

- `backend/python/tests/test_architecture_boundaries.py` enforces dependency boundaries in CI tests.

## Operational constraints

- Retention validation is environment-dependent:
  - Dev: `1 <= minutes <= 1440`
  - Prod: `10 <= minutes <= 1440`
- The frontend fetches the active limits from `GET /v1/config` and falls back to
  `1–1440 minutes` / `50 MB` if the endpoint is unavailable.
- Cloud deployment target: GCP serverless services via Terraform
