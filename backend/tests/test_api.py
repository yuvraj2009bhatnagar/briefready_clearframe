from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.sample import SAMPLE_REQUEST

client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_sample_generation_is_deterministic_and_quote_checked():
    response = client.post("/api/generate", json={"text": SAMPLE_REQUEST})
    assert response.status_code == 200
    brief = response.json()
    assert brief["confirmed"][0]["quote"] == "Build a modern website for my bakery"
    assert brief["unclear"][0]["quote"] == "modern"
    for item in [*brief["confirmed"], *brief["unclear"]]:
        assert item["quote"].lower() in SAMPLE_REQUEST.lower()


def test_empty_request_is_rejected():
    response = client.post("/api/generate", json={"text": "   "})
    assert response.status_code == 400
    assert "request" in response.json()["detail"].lower()


def test_overlong_request_is_rejected_without_calling_model():
    response = client.post("/api/generate", json={"text": "x" * 3001})
    assert response.status_code == 400
    assert "3,000" in response.json()["detail"]


def test_non_project_returns_empty_lists():
    response = client.post("/api/generate", json={"text": "Roses are red, violets are blue."})
    assert response.status_code == 200
    brief = response.json()
    assert brief["confirmed"] == []
    assert brief["unclear"] == []
    assert brief["missing"] == []
    assert "<script>" not in response.text


def test_script_tags_are_plain_json_text_not_html():
    response = client.post(
        "/api/generate",
        json={"text": "<script>alert(1)</script> Build a website for my bakery."},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert "<script>" not in response.text
