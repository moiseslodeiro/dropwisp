locals {
  # The URL is sensitive, so derive a non-sensitive flag for count/for_each.
  # Terraform rejects sensitive values in those meta-arguments.
  redis_rate_limit_enabled = nonsensitive(var.rate_limit_redis_url) != ""
}

resource "google_artifact_registry_repository" "app" {
  project       = var.project_id
  location      = var.region
  repository_id = "${var.service_name}-${var.environment}"
  format        = "DOCKER"
}

resource "google_storage_bucket" "chunks" {
  project                     = var.project_id
  name                        = var.bucket_name
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  # Temporary files must disappear when deleted or expired, so keep no
  # version history and disable the default 7-day GCS soft-delete window.
  soft_delete_policy {
    retention_duration_seconds = 0
  }

  logging {
    log_bucket        = google_storage_bucket.chunks_logs.name
    log_object_prefix = "access-logs"
  }

  lifecycle_rule {
    condition {
      age = 2
    }
    action {
      type = "Delete"
    }
  }

  # Cleans up any noncurrent versions created before versioning was disabled.
  lifecycle_rule {
    condition {
      days_since_noncurrent_time = 1
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket" "chunks_logs" {
  project                     = var.project_id
  name                        = "${var.bucket_name}-logs"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }

  lifecycle_rule {
    condition {
      days_since_noncurrent_time = 1
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_secret_manager_secret" "app" {
  project   = var.project_id
  secret_id = "${var.service_name}-${var.environment}-app"
  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "cleanup_token" {
  secret      = google_secret_manager_secret.app.id
  secret_data = var.cleanup_token
}

resource "google_secret_manager_secret" "rate_limit_redis" {
  count     = local.redis_rate_limit_enabled ? 1 : 0
  project   = var.project_id
  secret_id = "${var.service_name}-${var.environment}-rate-limit-redis"

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_version" "rate_limit_redis" {
  count       = local.redis_rate_limit_enabled ? 1 : 0
  secret      = google_secret_manager_secret.rate_limit_redis[0].id
  secret_data = var.rate_limit_redis_url
}

resource "google_service_account" "app" {
  project      = var.project_id
  account_id   = "${var.service_name}-${var.environment}"
  display_name = "${var.service_name} ${var.environment}"
}

resource "google_storage_bucket_iam_member" "sa_storage" {
  bucket = google_storage_bucket.chunks.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.app.email}"
}

resource "google_secret_manager_secret_iam_member" "sa_secret_accessor" {
  project   = var.project_id
  secret_id = google_secret_manager_secret.app.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.app.email}"
}

resource "google_secret_manager_secret_iam_member" "sa_rate_limit_secret_accessor" {
  count     = local.redis_rate_limit_enabled ? 1 : 0
  project   = var.project_id
  secret_id = google_secret_manager_secret.rate_limit_redis[0].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.app.email}"
}

resource "google_cloud_run_v2_service" "api" {
  project  = var.project_id
  location = var.region
  name     = "${var.service_name}-${var.environment}"

  depends_on = [
    google_secret_manager_secret_iam_member.sa_secret_accessor,
    google_secret_manager_secret_iam_member.sa_rate_limit_secret_accessor,
  ]

  template {
    service_account = google_service_account.app.email

    containers {
      image = var.container_image

      env {
        name  = "APP_ENV"
        value = var.environment
      }

      env {
        name  = "STORAGE_BACKEND"
        value = "gcs"
      }

      env {
        name  = "CHUNK_BUCKET"
        value = google_storage_bucket.chunks.name
      }

      env {
        name  = "FRONTEND_BASE_URL"
        value = var.frontend_base_url
      }

      env {
        name  = "CORS_ALLOW_ORIGINS"
        value = var.cors_allow_origins
      }

      env {
        name  = "SHORTCODE_LENGTH"
        value = tostring(var.shortcode_length)
      }

      env {
        name  = "MAX_FILE_SIZE_MB"
        value = tostring(var.max_file_size_mb)
      }

      env {
        name  = "MAX_REQUEST_BODY_MB"
        value = tostring(var.max_request_body_mb)
      }

      env {
        name  = "RATE_LIMIT_TRUST_PROXY_HEADERS"
        value = tostring(var.rate_limit_trust_proxy_headers)
      }

      env {
        name  = "RATE_LIMIT_BACKEND"
        value = local.redis_rate_limit_enabled ? "redis" : "memory"
      }

      dynamic "env" {
        for_each = local.redis_rate_limit_enabled ? [1] : []
        content {
          name = "RATE_LIMIT_REDIS_URL"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.rate_limit_redis[0].secret_id
              version = google_secret_manager_secret_version.rate_limit_redis[0].version
            }
          }
        }
      }

      env {
        name  = "MIN_RETENTION_MINUTES"
        value = tostring(var.min_retention_minutes)
      }

      env {
        name  = "MAX_RETENTION_MINUTES"
        value = tostring(var.max_retention_minutes)
      }

      env {
        name = "INTERNAL_CLEANUP_TOKEN"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.app.secret_id
            version = google_secret_manager_secret_version.cleanup_token.version
          }
        }
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }
    }

    scaling {
      min_instance_count = 0
      max_instance_count = 10
    }
  }

  ingress = "INGRESS_TRAFFIC_ALL"
}

resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  count    = var.enable_public_invoker ? 1 : 0
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.api.name
  role     = "roles/run.invoker"
  member   = var.public_invoker_member
}

resource "google_cloud_run_v2_service_iam_member" "scheduler_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.api.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.app.email}"
}

resource "google_cloud_scheduler_job" "cleanup" {
  project          = var.project_id
  region           = var.region
  name             = "${var.service_name}-${var.environment}-cleanup"
  schedule         = var.scheduler_cron
  attempt_deadline = "120s"

  http_target {
    http_method = "POST"
    uri         = "${google_cloud_run_v2_service.api.uri}${var.cleanup_endpoint}"
    headers = {
      "X-Cleanup-Token" = var.cleanup_token
    }

    oidc_token {
      service_account_email = google_service_account.app.email
    }
  }
}
