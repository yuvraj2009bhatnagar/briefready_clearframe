from __future__ import annotations

import asyncio
import json

import httpx

from backend.app import llm


def clear_provider_env(monkeypatch) -> None:
    for key in (
        "GROQ_API_KEY",
        "LLM_API_KEY",
        "LLM_BASE_URL",
        "LLM_MODEL",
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
