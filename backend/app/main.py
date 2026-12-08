from __future__ import annotations

import json
import os
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .llm import LLMError, generate_brief, transcribe_dictation
from .models import GenerateRequest

load_dotenv()


class SafeJSONResponse(JSONResponse):
    """JSON that cannot be mistaken for HTML by a browser or proxy."""

    def render(self, content: Any) -> bytes:
        data = json.dumps(content, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        data = data.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
        return data.encode("utf-8")


app = FastAPI(
    title="BriefReady API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
    default_response_class=SafeJSONResponse,
)

DIST_DIR = Path(__file__).resolve().parents[2] / "frontend" / "dist"

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window_seconds: int = 60) -> tuple[bool, int]:
        now = time.monotonic()
        hits = self._hits[key]
        while hits and now - hits[0] > window_seconds:
            hits.popleft()
        if len(hits) >= limit:
            retry_after = max(1, int(window_seconds - (now - hits[0])))
            return False, retry_after
        hits.append(now)
        return True, 0


limiter = RateLimiter()


def client_key(request: Request, scope: str) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    host = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    return f"{scope}:{host}"


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Permissions-Policy"] = "microphone=(self)"
    if request.url.path == "/api/docs":
        # Swagger UI ships its own assets and inline bootstrap script.
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "img-src 'self' data: https://fastapi.tiangolo.com; "
            "font-src 'self' data:; "
            "connect-src 'self'; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'"
        )
    else:
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; "
            "font-src 'self' data:; "
            "connect-src 'self' ws: wss:; "
            "media-src 'self' blob:; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'"
        )
    return response


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    message = "Check the request and try again."
    for error in exc.errors():
        if error.get("type") == "string_too_long":
            message = "The request is too long. Keep it under 3,000 characters."
            break
        if error.get("loc", [])[-1] == "text":
            message = "Enter a client request first."
            break
    return JSONResponse(status_code=400, content={"detail": message})


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(request: Request, exc: StarletteHTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail if isinstance(exc.detail, str) else "The request could not be completed."},
        headers=exc.headers,
    )


@app.exception_handler(LLMError)
async def llm_error_handler(request: Request, exc: LLMError):
    return JSONResponse(
        status_code=502,
        content={"detail": "The AI service is unavailable right now. Please try again in a moment."},
    )


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.post("/api/generate")
async def generate(payload: GenerateRequest, request: Request):
    allowed, retry_after = limiter.allow(client_key(request, "generate"), limit=8)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={"detail": "Too many briefs in a minute. Give it a moment and try again."},
            headers={"Retry-After": str(retry_after)},
        )

    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Enter a client request first.")
    if len(text) > 3000:
        raise HTTPException(status_code=400, detail="The request is too long. Keep it under 3,000 characters.")

    brief = await generate_brief(text)
    return brief.model_dump()


@app.post("/api/dictate")
async def dictate(request: Request, audio: UploadFile = File(...)):
    allowed, retry_after = limiter.allow(client_key(request, "dictate"), limit=20)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={"detail": "Too many dictation requests. Give it a moment and try again."},
            headers={"Retry-After": str(retry_after)},
        )

    data = await audio.read()
    await audio.close()
    if not data:
        raise HTTPException(status_code=400, detail="Record some audio first.")
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Recording is too large. Keep it under 5 MB.")

    content_type = (audio.content_type or "audio/webm").split(";")[0].strip().lower()
    transcript = await transcribe_dictation(data, audio.filename or "dictation.webm", content_type)
    return {"transcript": transcript}


if DIST_DIR.exists():
    assets = DIST_DIR / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{path:path}")
    async def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (DIST_DIR / path).resolve()
        if candidate.is_file() and str(candidate).startswith(str(DIST_DIR.resolve())):
            return FileResponse(candidate)
        return FileResponse(DIST_DIR / "index.html")
