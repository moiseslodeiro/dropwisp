from fastapi.testclient import TestClient

from app.config import settings
from app.main import create_app


def _client_with_origins(monkeypatch, origins: str) -> TestClient:
    monkeypatch.setattr(settings, "cors_allow_origins", origins)
    return TestClient(create_app())


def test_cors_is_disabled_by_default(monkeypatch):
    client = _client_with_origins(monkeypatch, "")

    response = client.get("/v1/config", headers={"Origin": "https://evil.example"})
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers

    preflight = client.options(
        "/v1/e2ee/uploads",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "access-control-allow-origin" not in preflight.headers


def test_cors_allows_configured_origin_without_credentials(monkeypatch):
    client = _client_with_origins(monkeypatch, "https://app.example.com/")

    preflight = client.options(
        "/v1/e2ee/uploads",
        headers={
            "Origin": "https://app.example.com",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == "https://app.example.com"
    assert "POST" in preflight.headers["access-control-allow-methods"]
    assert "content-type" in preflight.headers["access-control-allow-headers"].lower()

    response = client.get("/v1/config", headers={"Origin": "https://app.example.com"})
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://app.example.com"
    assert "access-control-allow-credentials" not in response.headers


def test_cors_rejects_unlisted_origin(monkeypatch):
    client = _client_with_origins(monkeypatch, "https://app.example.com")

    response = client.get("/v1/config", headers={"Origin": "https://evil.example"})
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers

    preflight = client.options(
        "/v1/e2ee/uploads",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 400
    assert "access-control-allow-origin" not in preflight.headers


def test_cors_accepts_multiple_configured_origins(monkeypatch):
    client = _client_with_origins(
        monkeypatch,
        "https://app.example.com, https://staging.example.com",
    )

    for origin in ("https://app.example.com", "https://staging.example.com"):
        response = client.get("/v1/config", headers={"Origin": origin})
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == origin
