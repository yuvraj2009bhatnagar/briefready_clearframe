from __future__ import annotations

import asyncio
import io
import json

import httpx
from fastapi.testclient import TestClient

from backend.app import llm, voice_provider
from backend.app.main import app

client = TestClient(app)


def clear_provider_env(monkeypatch) -> None:
    for key in (
        "GROQ_API_KEY",
        "LLM_API_KEY",
        "LLM_BASE_URL",
        "LLM_MODEL",
        "GNANI_API_KEY",
        "GNANI_BASE_URL",
        "GNANI_STT_MODEL",
        "GNANI_TTS_MODEL",
        "GNANI_TTS_VOICE",
        "GNANI_LANGUAGE",
    ):
        monkeypatch.delenv(key, raising=False)


def test_groq_is_the_default_text_provider(monkeypatch):
    clear_provider_env(monkeypatch)
    config = llm.settings()
    assert config.base_url == "https://api.groq.com/openai/v1"
    assert config.model == "openai/gpt-oss-120b"
    assert config.configured is False
    assert config.endpoint == "https://api.groq.com/openai/v1/chat/completions"


def test_groq_call_uses_bearer_auth_and_json_mode(monkeypatch):
    clear_provider_env(monkeypatch)
    monkeypatch.setenv("GROQ_API_KEY", "gsk-test")
    seen: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["auth"] = request.headers.get("authorization")
        body = json.loads(request.content)
        seen["model"] = body["model"]
        seen["format"] = body.get("response_format")
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"ok": true}'}}]},
        )

    content = asyncio.run(
        llm._call_json(
            "system",
            "user",
            100,
            llm.settings(),
            transport=httpx.MockTransport(handler),
        )
    )

    assert content == '{"ok": true}'
    assert seen["url"] == "https://api.groq.com/openai/v1/chat/completions"
    assert seen["auth"] == "Bearer gsk-test"
    assert seen["model"] == "openai/gpt-oss-120b"
    assert seen["format"] == {"type": "json_object"}


def test_groq_retries_without_json_format_when_rejected(monkeypatch):
    clear_provider_env(monkeypatch)
    monkeypatch.setenv("GROQ_API_KEY", "gsk-test")
    calls: list[bool] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        calls.append("response_format" in body)
        if "response_format" in body:
            return httpx.Response(400, json={"error": "unsupported field"})
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"ok": true}'}}]},
        )

    content = asyncio.run(
        llm._call_json(
            "system",
            "user",
            100,
            llm.settings(),
            transport=httpx.MockTransport(handler),
        )
    )

    assert content == '{"ok": true}'
    assert calls == [True, False]


def test_voice_status_reports_unconfigured(monkeypatch):
    clear_provider_env(monkeypatch)
    response = client.get("/api/voice/status")
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "gnani"
    assert body["configured"] is False
    assert body["stt"] is False
    assert body["tts"] is False


def test_stt_and_tts_return_503_when_unconfigured(tmp_path, monkeypatch):
    from backend.app.db import init_db
    from backend.app.main import limiter

    clear_provider_env(monkeypatch)
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.setenv("BRIEFREADY_DB_PATH", str(tmp_path / "provider_test.db"))
    limiter._hits.clear()
    init_db()
    authed = TestClient(app)
    res = authed.post(
        "/api/auth/signup",
        json={"name": "Voice Tester", "email": "voice@example.com", "password": "Password123!"},
    )
    assert res.status_code == 201
    authed.headers.update({"X-CSRF-Token": res.json()["csrf_token"]})

    stt = authed.post(
        "/api/voice/stt",
        files={"audio": ("answer.wav", io.BytesIO(b"RIFFfakewav"), "audio/wav")},
    )
    assert stt.status_code == 503

    tts = authed.post("/api/voice/tts", json={"text": "Hello"})
    assert tts.status_code == 503


def test_gnani_transcribe_sends_key_audio_and_model(monkeypatch):
    clear_provider_env(monkeypatch)
    monkeypatch.setenv("GNANI_API_KEY", "gnani-test")
    seen: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["key"] = request.headers.get("x-api-key-id")
        seen["content_type"] = request.headers.get("content-type", "")
        body = request.content
        seen["has_audio"] = b'name="audio_file"' in body
        seen["has_model"] = b"prisma-v3.0" in body
        return httpx.Response(200, json={"success": True, "transcript": "  five pages  "})

    transcript = asyncio.run(
        voice_provider.transcribe(
            b"RIFFfakewav",
            "answer.wav",
            "audio/wav",
            transport=httpx.MockTransport(handler),
        )
    )

    assert transcript == "five pages"
    assert seen["url"] == "https://api.vachana.ai/stt/v3"
    assert seen["key"] == "gnani-test"
    assert "multipart/form-data" in str(seen["content_type"])
    assert seen["has_audio"] is True
    assert seen["has_model"] is True


def test_gnani_synthesize_returns_audio(monkeypatch):
    clear_provider_env(monkeypatch)
    monkeypatch.setenv("GNANI_API_KEY", "gnani-test")
    seen: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["key"] = request.headers.get("x-api-key-id")
        body = json.loads(request.content)
        seen["voice"] = body["voice"]
        seen["model"] = body["model"]
        seen["container"] = body["audio_config"]["container"]
        return httpx.Response(
            200,
            content=b"ID3fake",
            headers={"content-type": "audio/mpeg"},
        )

    audio, media_type = asyncio.run(
        voice_provider.synthesize(
            "Hello there",
            transport=httpx.MockTransport(handler),
        )
    )

    assert audio == b"ID3fake"
    assert media_type == "audio/mpeg"
    assert seen["url"] == "https://api.vachana.ai/api/v1/tts/inference"
    assert seen["key"] == "gnani-test"
    assert seen["model"] == "timbre-v3.0"
    assert seen["container"] == "mp3"
