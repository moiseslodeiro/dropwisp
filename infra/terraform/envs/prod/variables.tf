variable "project_id" { type = string }
variable "region" { type = string }
variable "service_name" { type = string }
variable "container_image" { type = string }
variable "bucket_name" { type = string }
variable "frontend_base_url" { type = string }
variable "shortcode_length" {
  type    = number
  default = 8
}
variable "max_file_size_mb" {
  type    = number
  default = 50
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
  default = "*/5 * * * *"
}

variable "cleanup_token" {
  type      = string
  sensitive = true
}

variable "rate_limit_redis_url" {
  type      = string
  default   = ""
  sensitive = true
}

variable "cors_allow_origins" {
  type    = string
  default = ""
}
