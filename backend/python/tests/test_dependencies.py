def test_google_cloud_storage_is_installed():
    """GCS is the production storage backend, so its SDK must ship in the image."""
    import google.cloud.storage  # noqa: F401
