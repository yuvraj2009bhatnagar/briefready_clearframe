from __future__ import annotations

import os
from dataclasses import dataclass

import httpx


class VoiceProviderError(RuntimeError):
    """Raised when Gnani cannot transcribe or synthesise audio."""


@dataclass(frozen=True)
class GnaniSettings:
    api_key: str
    base_url: str
    stt_model: str
    tts_model: str
    voice: str
    language: str
    timeout: float

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    @property
    def stt_endpoint(self) -> str:
        return self.base_url.rstrip("/") + "/stt/v3"

    @property
    def tts_endpoint(self) -> str:
        return self.base_url.rstrip("/") + "/api/v1/tts/inference"


def settings() -> GnaniSettings:
    """Read Gnani configuration from the environment."""
    return GnaniSettings(
        api_key=(os.getenv("GNANI_API_KEY") or "").strip(),
        base_url=os.getenv("GNANI_BASE_URL", "https://api.vachana.ai").strip(),
        stt_model=os.getenv("GNANI_STT_MODEL", "prisma-v3.0").strip(),
        tts_model=os.getenv("GNANI_TTS_MODEL", "timbre-v3.0").strip(),
        voice=os.getenv("GNANI_TTS_VOICE", "Shivani").strip(),
        language=os.getenv("GNANI_LANGUAGE", "en-IN").strip(),
        timeout=float(os.getenv("GNANI_TIMEOUT_SECONDS", "30")),
    )


def _auth_headers(api_key: str) -> dict[str, str]:
    return {"X-API-Key-ID": api_key}


async def transcribe(
    audio: bytes,
    filename: str,
    content_type: str,
    language: str | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> str:
    """Transcribe one short recording with Gnani Prisma."""
    config = settings()
    if not config.configured:
        raise VoiceProviderError("Gnani voice is not configured.")

    chosen_language = (language or config.language).strip() or config.language
    files = {
        "audio_file": (
            filename or "answer.wav",
            audio,
            content_type or "audio/wav",
        )
    }
    data = {
        "model": config.stt_model,
        "language_code": chosen_language,
        "format": "verbatim",
    }

    try:
        async with httpx.AsyncClient(timeout=config.timeout, transport=transport) as client:
            response = await client.post(
                config.stt_endpoint,
                headers=_auth_headers(config.api_key),
                data=data,
                files=files,
            )
            response.raise_for_status()
            payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise VoiceProviderError("Gnani speech recognition is unavailable.") from exc

    if isinstance(payload, dict) and payload.get("success") is False:
        raise VoiceProviderError("Gnani could not transcribe that answer.")

    transcript = ""
    if isinstance(payload, dict):
        transcript = str(payload.get("transcript") or "")
    return transcript.strip()


async def synthesize(
    text: str,
    language: str | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> tuple[bytes, str]:
    """Synthesise a short reply with Gnani Timbre and return audio bytes."""
    config = settings()
    if not config.configured:
        raise VoiceProviderError("Gnani voice is not configured.")

    clean = text.strip()
    if not clean:
        raise VoiceProviderError("There is nothing to speak.")

    clean = clean[:2000]
    chosen_language = (language or config.language).strip() or config.language

    payload = {
        "text": clean,
        "voice": config.voice,
        "model": config.tts_model,
        "language": chosen_language,
        "audio_config": {
            "container": "mp3",
            "sample_rate": 22050,
            "bitrate": "64k",
            "num_channels": 1,
        },
    }
    headers = {**_auth_headers(config.api_key), "Content-Type": "application/json"}

    try:
        async with httpx.AsyncClient(timeout=config.timeout, transport=transport) as client:
            response = await client.post(config.tts_endpoint, headers=headers, json=payload)
            response.raise_for_status()
    except httpx.HTTPError as exc:
        raise VoiceProviderError("Gnani text to speech is unavailable.") from exc

    if not response.content:
        raise VoiceProviderError("Gnani returned empty audio.")

    media_type = (response.headers.get("content-type") or "audio/mpeg").split(";")[0].strip()
    if not media_type.startswith("audio/"):
        media_type = "audio/mpeg"
    return response.content, media_type
