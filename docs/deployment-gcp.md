# GCP Deployment with Terraform

## Directory layout

- Module: `infra/terraform/modules/serverless_stack`
- Environments:
  - `infra/terraform/envs/dev`
  - `infra/terraform/envs/prod`

## Services provisioned

- Cloud Run (API)
- Artifact Registry (Docker images)
- Cloud Storage (chunk data, public access prevention, version lifecycle cleanup)
- Secret Manager (cleanup token secret + version)
- Cloud Scheduler (TTL cleanup trigger)
- Least-privilege IAM bindings for the service account

## Security-related Terraform behavior

- The cleanup token is stored in Secret Manager and injected into Cloud Run via
  `secretKeyRef` instead of a plaintext container environment value.
- Cloud Scheduler can still read the token from `terraform.tfvars` to build its
  `X-Cleanup-Token` header; protect the tfvars file and Terraform state accordingly.
- Buckets use uniform access and enforced public access prevention. The chunks
  bucket disables object versioning and sets soft-delete retention to 0 seconds,
  so expired objects and files removed after download disappear immediately
  (legacy noncurrent versions are still cleaned by lifecycle). Access logs go to
  a separate bucket retained for 30 days.
- The service account receives bucket-scoped object access and secret-scoped
  accessor permissions rather than project-wide roles.

## Distributed rate limiting (optional)

The limiter defaults to per-instance memory. Set `rate_limit_redis_url` in
`terraform.tfvars` to enable a shared Redis/Valkey limiter across Cloud Run
instances (for example Upstash over TLS, or Memorystore with a Serverless VPC
connector and private egress). If the URL is left empty, each Cloud Run instance
keeps its own counters, so the effective limit scales with the number of running
instances (up to 10).

- The URL is stored in Secret Manager and injected with `secretKeyRef`.
- Terraform sets `RATE_LIMIT_BACKEND=redis` automatically when the URL is non-empty.
- If Redis is unreachable, the API logs a warning and falls back to per-instance
  memory buckets so downloads keep working.
- Leaving `rate_limit_redis_url` empty keeps the default in-memory behavior and
  creates no extra resources.

## Backend runtime

- Primary API runtime: Python FastAPI (`backend/python`)
- Container entrypoint: `uvicorn app.main:app --host 0.0.0.0 --port 8080`

## Bootstrap flow (dev)

```bash
cd infra/terraform/envs/dev
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## Bootstrap flow (prod)

```bash
cd infra/terraform/envs/prod
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## Variable isolation

Each environment uses independent `terraform.tfvars` values for:
- `project_id`
- `region`
- `container_image`
- `bucket_name`
- `scheduler_cron`

## Validation commands

```bash
cd infra/terraform/envs/dev
terraform init -backend=false
terraform validate

cd ../prod
terraform init -backend=false
terraform validate
```

## Rollback

- Revert Python backend image tag to last known-good release and redeploy Cloud Run.
- If infrastructure rollback is needed, use prior module version and run `terraform apply`.
