output "cloud_run_url" {
  value = google_cloud_run_v2_service.api.uri
}

output "artifact_repo" {
  value = google_artifact_registry_repository.app.id
}

output "bucket_name" {
  value = google_storage_bucket.chunks.name
}
