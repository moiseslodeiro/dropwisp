terraform {
  required_version = ">= 1.6.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

module "serverless_stack" {
  source                = "../../modules/serverless_stack"
  project_id            = var.project_id
  region                = var.region
  environment           = "prod"
  service_name          = var.service_name
  container_image       = var.container_image
  bucket_name           = var.bucket_name
  frontend_base_url     = var.frontend_base_url
  shortcode_length      = var.shortcode_length
  max_file_size_mb      = var.max_file_size_mb
  min_retention_minutes = var.min_retention_minutes
  max_retention_minutes = var.max_retention_minutes
  scheduler_cron        = var.scheduler_cron
  cleanup_token         = var.cleanup_token
  rate_limit_redis_url  = var.rate_limit_redis_url
  cors_allow_origins    = var.cors_allow_origins
}
