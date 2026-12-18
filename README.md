# Dropwisp

Encrypted temporary file sharing app.

## Components

| Component | Purpose | Guide |
| --- | --- | --- |
| Frontend | Web app (upload/download UX) | [frontend/README.md](frontend/README.md) |
| Landing | Bilingual marketing site (GitHub Pages) | [landing/README.md](landing/README.md) |
| Backend | Python FastAPI service | [backend/python/README.md](backend/python/README.md) |
| Infrastructure | Terraform for GCP deploy | [infra/README.md](infra/README.md) |
| Architecture/flows | Cross-cutting docs | [docs/](docs/) |

## Tech stack

- Frontend: Vite + TypeScript + Preact + Tailwind CSS + daisyUI
- Backend API: Python 3.12 + FastAPI + Uvicorn + Pydantic
- Security/crypto: Web Crypto API (client-side E2EE) + `cryptography` (server-side encryption path)
- Storage backends: Local filesystem (`backend/tmp`) and Google Cloud Storage (`STORAGE_BACKEND=gcs`)
- Infra: Terraform on GCP (Cloud Run, Artifact Registry, Cloud Storage, Secret Manager, Cloud Scheduler, IAM)

## Prerequisites

- Node.js 20+
- Python 3.12+
- Terraform 1.6+
- Docker (for API image build)
- gcloud CLI authenticated for GCP deployment

## Monorepo quickstart

From the repo root, run each component with its own guide:

1. Frontend setup and run: [frontend/README.md](frontend/README.md)
2. Backend setup and run: [backend/python/README.md](backend/python/README.md)
3. Infra deploy workflow: [infra/README.md](infra/README.md)

> [!TIP]
> For a full deployment walkthrough and variables, use [infra/README.md](infra/README.md) first, then the detailed runbook in [docs/deployment-gcp.md](docs/deployment-gcp.md).

## Quickstart (local)

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Notes:
- Dev server proxies `/v1`, `/healthz`, and `/readyz` to `BACKEND_URL` (default `http://127.0.0.1:8080`).
- Optional direct API base URL can be set with `VITE_API_BASE_URL`.
- Older browsers that do not support ES modules (e.g. older Kindle browsers) need `npm run legacy:serve` in `frontend/` instead of the dev server.

### Landing page

```bash
cd landing
python3 -m http.server 4173
```

Open <http://localhost:4173> for Spanish and <http://localhost:4173/en/> for English.
The static site has no build step or runtime dependencies. See
[landing/README.md](landing/README.md) for GitHub Pages deployment and configuration.

### Backend (Python)

```bash
cd backend/python
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python run.py
```

Server defaults:
- `APP_ENV=dev`
- `HOST=0.0.0.0`
- `PORT=8080`
- `STORAGE_BACKEND=local`
- `FRONTEND_BASE_URL` unset (share URLs use the incoming request host, e.g. `http://<lan-ip>:5173`)

### Run tests

Frontend:

```bash
cd frontend
npm test
```

Backend:

```bash
cd backend/python
pip install -r requirements-dev.txt
pytest
```

## Key behavior and limits

- Password is required for upload and download.
- New uploads require a password of at least 8 characters. Downloads accept any
  non-empty password so older links keep working.
- Download page route is `/d/<short-id>`.
- Share URLs use `FRONTEND_BASE_URL` when configured; otherwise they are built
  from the host and port used to invoke the API (for example a LAN IP instead of
  `localhost`). The Vite dev proxy preserves the browser's `Host` header.
- Devices without Web Crypto (`crypto.subtle`, e.g. plain HTTP on a LAN IP) get
  an upfront notice, have client-side encryption disabled, and default to
  server-side encryption.
- Older browsers (such as older Kindle browsers) are supported through the
  frontend legacy build: `npm run legacy:serve` in `frontend/` builds and
  previews ES5/nomodule chunks, a plain-CSS fallback theme, and a text logo for
  browsers without modern CSS/SVG support. `vite dev` remains modern-only.
- Retention range is environment-dependent:
  - Dev: 1 to 1440 minutes
  - Prod: 10 to 1440 minutes
- Optional single-use behavior: files can be deleted after successful download.

## Useful environment variables

Backend (`backend/python`):

- `APP_ENV` (default: `dev`)
- `HOST` (default: `0.0.0.0`)
- `PORT` (default: `8080`)
- `STORAGE_BACKEND` (`local` or `gcs`, default: `local`)
- `CHUNK_BUCKET` (required when `STORAGE_BACKEND=gcs`)
- `FRONTEND_BASE_URL` (optional public base URL for share links; when empty,
  share URLs use the host of the incoming request, e.g. a LAN IP)
- `CORS_ALLOW_ORIGINS` (comma-separated exact browser origins allowed to call the API cross-origin; empty means same-origin only)
- `MIN_RETENTION_MINUTES`, `MAX_RETENTION_MINUTES`
- `MAX_FILE_SIZE_MB` (default: `50`)
- `MAX_REQUEST_BODY_MB` (default: `0`; derives the HTTP body limit from `MAX_FILE_SIZE_MB`)
- `RATE_LIMIT_TRUST_PROXY_HEADERS` (default: `false`; enable only behind a trusted proxy)
- `RATE_LIMIT_BACKEND` (`memory` or `redis`, default: `memory`)
- `RATE_LIMIT_REDIS_URL` (required when `RATE_LIMIT_BACKEND=redis`)
- `SHORTCODE_LENGTH` (default: `6`)
- `INTERNAL_CLEANUP_TOKEN` (required to authorize `/internal/cleanup`)

## Bundle size check

```bash
cd frontend
npm run build
npm run size
```

This generates [docs/frontend-bundle-size.md](docs/frontend-bundle-size.md).

## Deployment (GCP + Terraform)

Reference: [docs/deployment-gcp.md](docs/deployment-gcp.md).

Component runbook: [infra/README.md](infra/README.md).

### 1) Build and push backend image

Example for `dev` (adapt `PROJECT_ID`, `REGION`, and tags):

```bash
set PROJECT_ID=my-gcp-project-dev
set REGION=europe-west1
set REPO=dropwisp-api-dev
set IMAGE=api
set TAG=v1

gcloud auth configure-docker %REGION%-docker.pkg.dev
docker build -t %REGION%-docker.pkg.dev/%PROJECT_ID%/%REPO%/%IMAGE%:%TAG% backend/python
docker push %REGION%-docker.pkg.dev/%PROJECT_ID%/%REPO%/%IMAGE%:%TAG%
```

### 2) Configure Terraform variables

Dev:

```bash
cd infra/terraform/envs/dev
copy terraform.tfvars.example terraform.tfvars
```

Prod:

```bash
cd infra/terraform/envs/prod
copy terraform.tfvars.example terraform.tfvars
```

Set at least:
- `project_id`
- `region`
- `container_image` (the pushed image URL)
- `bucket_name`
- `frontend_base_url`
- retention and scheduler values for the target environment

### 3) Plan and apply

Dev:

```bash
cd infra/terraform/envs/dev
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

Prod:

```bash
cd infra/terraform/envs/prod
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

### 4) Validate Terraform configuration

```bash
cd infra/terraform/envs/dev
terraform init -backend=false
terraform validate

cd ../prod
terraform init -backend=false
terraform validate
```

### 5) Rollback strategy

- Prefer redeploying the previous stable Python image tag.
- If infra rollback is needed, apply the previous Terraform module/version.

## Transfer flow details

See [docs/password-download-flow.md](docs/password-download-flow.md) for password-gated upload/download behavior.

## Documentation index

- [Architecture](docs/architecture.md)
- [API contract](docs/api-contract.md)
- [Password download flow](docs/password-download-flow.md)
- [Deployment on GCP](docs/deployment-gcp.md)
- [Verification checklist](docs/verification-checklist.md)
- [Frontend bundle size report](docs/frontend-bundle-size.md)

## Troubleshooting

- `npm install` fails:
  - Remove `node_modules` and lockfile, then retry.
- Backend cannot bind port:
  - Set a free port: `PORT=8081`.
- Terraform provider auth error:
  - Run `gcloud auth application-default login`.
- Terraform state lock issues:
  - Verify backend config and ensure only one active apply.
