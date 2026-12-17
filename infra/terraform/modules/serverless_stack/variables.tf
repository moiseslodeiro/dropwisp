variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "environment" {
  type = string
}

variable "service_name" {
  type = string
}

variable "container_image" {
  type = string
}

variable "bucket_name" {
  type = string
}

variable "frontend_base_url" {
  type        = string
  description = "Public base URL of the frontend app, e.g. https://share.example.com. Used to build share links."
}

variable "shortcode_length" {
  type    = number
  default = 6
}

variable "max_file_size_mb" {
  type    = number
  default = 50
}

variable "max_request_body_mb" {
  type        = number
  default     = 0
  description = "Maximum HTTP request body in MiB. 0 derives it from max_file_size_mb."
}

variable "rate_limit_trust_proxy_headers" {
  type        = bool
  default     = true
  description = "Trust the last X-Forwarded-For value (enabled for Cloud Run)."
}

variable "rate_limit_redis_url" {
  type        = string
  default     = ""
  sensitive   = true
  description = "Optional Redis/Valkey URL for distributed rate limiting (e.g. rediss://...). Empty uses per-instance memory."
}

variable "min_retention_minutes" {
  type    = number
  default = 10
}

variable "max_retention_minutes" {
  type    = number
  default = 1440
}

variable "scheduler_cron" {
  type    = string
  default = "*/10 * * * *"
}

variable "cleanup_endpoint" {
  type    = string
  default = "/internal/cleanup"
}

variable "cleanup_token" {
  type        = string
  sensitive   = true
  description = "Shared token required by /internal/cleanup via X-Cleanup-Token header."
}

variable "enable_public_invoker" {
  type        = bool
  default     = true
  description = "Whether to grant public invoke access to Cloud Run."
}

variable "public_invoker_member" {
  type        = string
  default     = "allUsers"
  description = "Principal granted Cloud Run invoker role when public invoker is enabled."
}

variable "cors_allow_origins" {
  type        = string
  default     = ""
  description = "Comma-separated exact origins allowed to call the API cross-origin. Empty keeps same-origin-only."
}
