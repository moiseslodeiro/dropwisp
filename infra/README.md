# Dropwisp Infrastructure

Terraform infrastructure for deploying Dropwisp API to GCP.

## Structure

| Path | Purpose |
| --- | --- |
| `terraform/modules/serverless_stack` | Reusable infrastructure module |
| `terraform/envs/dev` | Development environment wiring |
| `terraform/envs/prod` | Production environment wiring |

## What it provisions

- Cloud Run service (API)
- Artifact Registry repository (Docker images)
- Cloud Storage bucket (chunks/manifests) with public access prevention; versioning and soft delete disabled so deleted or expired chunks are removed immediately (access logs are kept in a separate bucket for 30 days)
- Secret Manager secret + version for the cleanup token
- Cloud Scheduler cleanup job
- Least-privilege IAM: bucket-scoped object access and secret-scoped accessor

The cleanup token is stored in Secret Manager and injected into Cloud Run via
`secretKeyRef`; it is no longer written as a plaintext container environment value.
Cloud Scheduler still needs the token value in its HTTP header, so keep
`cleanup_token` in a secured `terraform.tfvars` and restrict access to Terraform state.

The optional `rate_limit_redis_url` is also stored in Secret Manager. When set,
the API shares rate-limit counters across Cloud Run instances; when empty, it uses
per-instance memory buckets and no extra resources are created.

## Prerequisites

- Terraform 1.6+
- gcloud CLI authenticated
- Access to target GCP project(s)

## Environment setup

Dev:

```bash
cd terraform/envs/dev
copy terraform.tfvars.example terraform.tfvars
```

Prod:

```bash
cd terraform/envs/prod
copy terraform.tfvars.example terraform.tfvars
```

Set at least:
- `project_id`
- `region`
- `service_name`
- `container_image`
- `bucket_name`
- `frontend_base_url`
- `cleanup_token` (shared token used by Cloud Scheduler to call `/internal/cleanup`)

Set `cors_allow_origins` to the exact frontend origin (comma-separated) when the
static frontend is hosted on a different origin than the Cloud Run API; leave it
empty for same-origin deployments.

Leaving `rate_limit_redis_url` empty uses per-instance memory rate limits, so the
effective limit scales with the number of running Cloud Run instances (up to 10).
Set it for public production deployments; the API falls back to memory buckets if
Redis becomes unreachable.

## Validate and apply

Dev:

```bash
cd terraform/envs/dev
terraform init
terraform validate
terraform plan -out tfplan
terraform apply tfplan
```

Prod:

```bash
cd terraform/envs/prod
terraform init
terraform validate
terraform plan -out tfplan
terraform apply tfplan
```

## Rollback guidance

- Primary rollback: redeploy previous stable Python image tag.
- If infra regression occurs: apply previous known-good Terraform module/config version.

## Navigation

- Main project guide: [README.md](../README.md)
- Frontend guide: [frontend/README.md](../frontend/README.md)
- Backend guide: [backend/python/README.md](../backend/python/README.md)

## Related docs

- [Deployment on GCP](../docs/deployment-gcp.md)
- [Architecture](../docs/architecture.md)
