import pytest
from fastapi.testclient import TestClient

from backend.app.db import init_db
from backend.app.main import app, limiter
from backend.app.sample import SAMPLE_REQUEST


@pytest.fixture()
def authed_client(tmp_path, monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.setenv("BRIEFREADY_DB_PATH", str(tmp_path / "test_api.db"))
    limiter._hits.clear()
    init_db()
    c = TestClient(app)
    res = c.post(
        "/api/auth/signup",
        json={"name": "Test User", "email": "tester@example.com", "password": "Password123!"},
    )
    assert res.status_code == 201
    csrf = res.json()["csrf_token"]
    c.headers.update({"X-CSRF-Token": csrf})
    return c


def test_health():
    client = TestClient(app)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_sample_generation_is_deterministic_and_quote_checked(authed_client):
    response = authed_client.post("/api/generate", json={"text": SAMPLE_REQUEST})
    assert response.status_code == 200
    brief = response.json()
    assert brief["confirmed"][0]["quote"] == "Build a modern website for my bakery"
    assert brief["unclear"][0]["quote"] == "modern"
    for item in [*brief["confirmed"], *brief["unclear"]]:
        assert item["quote"].lower() in SAMPLE_REQUEST.lower()


def test_empty_request_is_rejected(authed_client):
    response = authed_client.post("/api/generate", json={"text": "   "})
    assert response.status_code == 400
    assert "request" in response.json()["detail"].lower()


def test_overlong_request_is_rejected_without_calling_model(authed_client):
    response = authed_client.post("/api/generate", json={"text": "x" * 3001})
    assert response.status_code == 400
    assert "3,000" in response.json()["detail"]


def test_non_project_returns_empty_lists(authed_client, monkeypatch):
    # Keep this test deterministic: without an LLM key the endpoint uses the
    # local analyser instead of calling a live model that can vary or time out.
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    response = authed_client.post("/api/generate", json={"text": "Roses are red, violets are blue."})
    assert response.status_code == 200
    brief = response.json()
    assert brief["confirmed"] == []
    assert brief["unclear"] == []
    assert brief["missing"] == []
    assert "<script>" not in response.text


def test_script_tags_are_plain_json_text_not_html(authed_client):
    response = authed_client.post(
        "/api/generate",
        json={"text": "<script>alert(1)</script> Build a website for my bakery."},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert "<script>" not in response.text


def test_voice_turn_rejects_unverified_patch_from_model(authed_client, monkeypatch):
    from backend.app import main

    async def fake_turn(brief, history, utterance, corpus):
        from backend.app.models import VoicePatch, VoiceTurnResponse

        return VoiceTurnResponse(
            reply="Got it.",
            patches=[VoicePatch(op="resolve", item_id="m1", text="Five pages", quote="five pages")],
            next_item_id="m2",
            done=False,
        )

    monkeypatch.setattr(main, "voice_turn", fake_turn)
    brief = authed_client.post("/api/generate", json={"text": SAMPLE_REQUEST}).json()
    response = authed_client.post(
        "/api/voice/turn",
        json={"brief": brief, "history": [], "utterance": "three pages"},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["patches"] == []
    assert "couldn't match" in payload["reply"].lower()
