from __future__ import annotations

import json
import os
import secrets
import sqlite3
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .auth import (
    AuthenticatedUser,
    clear_session_cookie,
    consume_auth_token,
    create_auth_token,
    create_session,
    get_optional_user_async,
    hash_password,
    is_local_dev,
    iso_now,
    require_user,
    revoke_all_user_sessions,
    revoke_session,
    set_session_cookie,
    set_supabase_cookies,
    verify_password,
)
from .db import get_db, init_db
from .pdf_export import build_brief_pdf
from .supabase_client import (
    sb_delete_brief,
    sb_delete_user,
    sb_get_brief,
    sb_get_user,
    sb_github_oauth_url,
    sb_insert_brief,
    sb_list_briefs,
    sb_login,
    sb_logout,
    sb_recover,
    sb_resend_signup,
    sb_signup,
    sb_update_brief,
    sb_update_user,
    supabase_config,
)
from .llm import LLMError, generate_brief, transcribe_dictation, voice_turn
from .models import (
    Brief,
    ChangePasswordRequest,
    DeleteAccountRequest,
    ForgotPasswordRequest,
    GenerateRequest,
    LoginRequest,
    OAuthExchangeRequest,
    PdfExportRequest,
    ResetPasswordRequest,
    SaveBriefRequest,
    SignupRequest,
    SpeechRequest,
    UpdateBriefRequest,
    UpdateProfileRequest,
    VerifyEmailRequest,
    VoiceTurnRequest,
    VoiceTurnResponse,
)
from .verification import truncate
from .voice_logic import build_corpus, verify_patches
from .voice_provider import (
    VoiceProviderError,
    settings as gnani_settings,
    synthesize,
    transcribe,
)

load_dotenv()


class SafeJSONResponse(JSONResponse):
    """JSON that cannot be mistaken for HTML by a browser or proxy."""

    def render(self, content: Any) -> bytes:
        data = json.dumps(content, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        data = data.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
        return data.encode("utf-8")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if not supabase_config().configured:
        init_db()
    yield


app = FastAPI(
    title="BriefReady API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
    default_response_class=SafeJSONResponse,
    lifespan=lifespan,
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
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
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


def rate_limit_response(request: Request, scope: str, limit: int, message: str) -> JSONResponse | None:
    allowed, retry_after = limiter.allow(client_key(request, scope), limit=limit)
    if allowed:
        return None
    return JSONResponse(
        status_code=429,
        content={"detail": message},
        headers={"Retry-After": str(retry_after)},
    )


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
        loc = error.get("loc", [])
        field = loc[-1] if loc else ""
        if error.get("type") == "string_too_long":
            message = "The request is too long. Keep it under 3,000 characters."
            break
        if error.get("type") == "value_error" and error.get("msg"):
            message = str(error["msg"]).removeprefix("Value error, ")
            break
        if field == "utterance":
            message = "Keep each spoken or typed answer under 500 characters."
            break
        if field == "text":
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


@app.exception_handler(VoiceProviderError)
async def voice_provider_error_handler(request: Request, exc: VoiceProviderError):
    return JSONResponse(
        status_code=502,
        content={"detail": "The Gnani voice service is unavailable right now. Type your answer instead."},
    )


MAX_AUDIO_BYTES = 5 * 1024 * 1024
ALLOWED_AUDIO_TYPES = {
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/ogg",
    "audio/flac",
    "audio/aac",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "audio/webm",
    "audio/webm;codecs=opus",
}


@app.get("/api/health")
async def health():
    return {"status": "ok"}


def _user_payload(user_row: dict[str, Any] | AuthenticatedUser) -> dict[str, Any]:
    if isinstance(user_row, AuthenticatedUser):
        return {
            "id": user_row.id,
            "email": user_row.email,
            "name": user_row.name,
            "email_verified": user_row.email_verified,
            "created_at": user_row.created_at,
        }
    return {
        "id": str(user_row["id"]),
        "email": str(user_row["email"]),
        "name": str(user_row["name"]),
        "email_verified": bool(user_row["email_verified"]),
        "created_at": str(user_row["created_at"]),
    }


def _derive_title(brief: Brief, original_text: str, explicit_title: str | None = None) -> str:
    if explicit_title and explicit_title.strip():
        return truncate(explicit_title.strip(), 120)
    if brief.overview and brief.overview.strip():
        return truncate(brief.overview.strip(), 90)
    return truncate(original_text.strip(), 80) or "Untitled Brief"


async def _save_brief_record(
    user: AuthenticatedUser,
    original_text: str,
    brief: Brief,
    voice_history: list[dict[str, Any]] | None = None,
    title: str | None = None,
) -> str:
    final_title = _derive_title(brief, original_text, title)
    if supabase_config().configured:
        created = await sb_insert_brief(
            user.access_token,
            {
                "user_id": user.id,
                "title": final_title,
                "original_text": original_text,
                "brief_json": brief.model_dump(),
                "voice_history_json": voice_history or [],
                "confirmed_count": len(brief.confirmed),
                "unclear_count": len(brief.unclear),
                "missing_count": len(brief.missing),
            },
        )
        return str(created["id"])

    brief_id = str(uuid.uuid4())
    now = iso_now()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO briefs (
                id, user_id, title, original_text, brief_json, voice_history_json,
                confirmed_count, unclear_count, missing_count, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                brief_id,
                user.id,
                final_title,
                original_text,
                json.dumps(brief.model_dump(), ensure_ascii=False),
                json.dumps(voice_history or [], ensure_ascii=False),
                len(brief.confirmed),
                len(brief.unclear),
                len(brief.missing),
                now,
                now,
            ),
        )
    return brief_id


@app.get("/api/auth/me")
async def auth_me(request: Request, response: Response):
    user = await get_optional_user_async(request, response)
    if not user:
        return {"authenticated": False, "user": None, "csrf_token": None}
    return {
        "authenticated": True,
        "user": _user_payload(user),
        "csrf_token": user.csrf_token,
    }


@app.post("/api/auth/signup", status_code=201)
async def auth_signup(payload: SignupRequest, request: Request):
    limited = rate_limit_response(request, "signup", 5, "Too many signup attempts. Please wait a minute and try again.")
    if limited:
        return limited

    if supabase_config().configured:
        origin = str(request.base_url).rstrip("/")
        sb_res = await sb_signup(payload.name, payload.email, payload.password, redirect_to=origin)
        sb_user = sb_res.get("user") or sb_res
        access_token = sb_res.get("access_token")
        refresh_token = sb_res.get("refresh_token")
        user_obj = {
            "id": str(sb_user.get("id") or ""),
            "email": str(sb_user.get("email") or payload.email),
            "name": payload.name,
            "email_verified": bool(sb_user.get("email_confirmed_at")),
            "created_at": str(sb_user.get("created_at") or iso_now()),
        }
        if access_token and refresh_token:
            csrf_token = secrets.token_urlsafe(24)
            response = SafeJSONResponse(
                status_code=201,
                content={"user": user_obj, "csrf_token": csrf_token, "needs_email_verification": False},
            )
            set_supabase_cookies(response, str(access_token), str(refresh_token), csrf_token, request)
            return response
        return SafeJSONResponse(
            status_code=201,
            content={
                "user": user_obj,
                "csrf_token": None,
                "needs_email_verification": True,
                "detail": "Account created! Check your email to confirm your address, then sign in.",
            },
        )

    user_id = str(uuid.uuid4())
    now = iso_now()
    pw_hash = hash_password(payload.password)

    try:
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO users (id, email, name, password_hash, email_verified, created_at, updated_at)
                VALUES (?, ?, ?, ?, 0, ?, ?)
                """,
                (user_id, payload.email, payload.name, pw_hash, now, now),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="An account with that email already exists.")

    verify_token = create_auth_token(user_id, "verify_email")
    raw_session, csrf_token = create_session(user_id)

    body: dict[str, Any] = {
        "user": {
            "id": user_id,
            "email": payload.email,
            "name": payload.name,
            "email_verified": False,
            "created_at": now,
        },
        "csrf_token": csrf_token,
    }
    if is_local_dev(request):
        body["dev_verify_token"] = verify_token

    response = SafeJSONResponse(status_code=201, content=body)
    set_session_cookie(response, raw_session, request)
    return response


@app.post("/api/auth/login")
async def auth_login(payload: LoginRequest, request: Request):
    limited = rate_limit_response(request, "login", 8, "Too many login attempts. Wait a minute and try again.")
    if limited:
        return limited

    if supabase_config().configured:
        sb_res = await sb_login(payload.email, payload.password)
        sb_user = sb_res.get("user") or {}
        meta = sb_user.get("user_metadata") or {}
        email = str(sb_user.get("email") or payload.email)
        user_obj = {
            "id": str(sb_user["id"]),
            "email": email,
            "name": str(meta.get("name") or email.split("@")[0] or "User"),
            "email_verified": bool(sb_user.get("email_confirmed_at")),
            "created_at": str(sb_user.get("created_at") or iso_now()),
        }
        csrf_token = secrets.token_urlsafe(24)
        response = SafeJSONResponse(
            status_code=200,
            content={"user": user_obj, "csrf_token": csrf_token},
        )
        set_supabase_cookies(
            response,
            str(sb_res["access_token"]),
            str(sb_res["refresh_token"]),
            csrf_token,
            request,
        )
        return response

    with get_db() as conn:
        row = conn.execute(
            "SELECT id, email, name, password_hash, email_verified, created_at FROM users WHERE email = ?",
            (payload.email,),
        ).fetchone()

    if not row or not verify_password(payload.password, str(row["password_hash"])):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    raw_session, csrf_token = create_session(str(row["id"]))
    response = SafeJSONResponse(
        status_code=200,
        content={"user": _user_payload(dict(row)), "csrf_token": csrf_token},
    )
    set_session_cookie(response, raw_session, request)
    return response


@app.get("/api/auth/github/url")
async def auth_github_url(request: Request):
    if not supabase_config().configured:
        raise HTTPException(status_code=503, detail="GitHub Sign-In requires Supabase configuration.")
    origin = str(request.base_url).rstrip("/")
    return {"url": sb_github_oauth_url(origin)}


@app.post("/api/auth/oauth/exchange")
async def auth_oauth_exchange(payload: OAuthExchangeRequest, request: Request):
    if not supabase_config().configured:
        raise HTTPException(status_code=503, detail="OAuth exchange requires Supabase configuration.")
    sb_user = await sb_get_user(payload.access_token)
    if not sb_user:
        raise HTTPException(status_code=401, detail="Google sign-in session is invalid or expired.")

    meta = sb_user.get("user_metadata") or {}
    email = str(sb_user.get("email") or "")
    name = str(meta.get("full_name") or meta.get("name") or email.split("@")[0] or "User")
    user_obj = {
        "id": str(sb_user["id"]),
        "email": email,
        "name": name,
        "email_verified": bool(sb_user.get("email_confirmed_at") or True),
        "created_at": str(sb_user.get("created_at") or iso_now()),
    }
    csrf_token = secrets.token_urlsafe(24)
    response = SafeJSONResponse(
        status_code=200,
        content={"user": user_obj, "csrf_token": csrf_token},
    )
    set_supabase_cookies(
        response,
        payload.access_token,
        payload.refresh_token or "",
        csrf_token,
        request,
    )
    return response


@app.post("/api/auth/logout")
async def auth_logout(request: Request, user: AuthenticatedUser = Depends(require_user)):
    if supabase_config().configured and user.access_token:
        await sb_logout(user.access_token)
    else:
        revoke_session(user.session_id)
    response = SafeJSONResponse(status_code=200, content={"ok": True})
    clear_session_cookie(response, request)
    return response


@app.post("/api/auth/forgot-password")
async def auth_forgot_password(payload: ForgotPasswordRequest, request: Request):
    limited = rate_limit_response(request, "forgot", 4, "Too many reset requests. Please wait a minute and try again.")
    if limited:
        return limited

    if supabase_config().configured:
        origin = str(request.base_url).rstrip("/")
        await sb_recover(payload.email, redirect_to=origin)
        return {
            "detail": "If an account exists for that email, a password reset link has been sent to your inbox."
        }

    dev_token: str | None = None
    with get_db() as conn:
        row = conn.execute("SELECT id FROM users WHERE email = ?", (payload.email,)).fetchone()
    if row:
        token = create_auth_token(str(row["id"]), "reset_password")
        if is_local_dev(request):
            dev_token = token

    body: dict[str, Any] = {
        "detail": "If an account exists for that email, a password reset token has been generated."
    }
    if dev_token:
        body["dev_reset_token"] = dev_token
    return body


@app.post("/api/auth/reset-password")
async def auth_reset_password(payload: ResetPasswordRequest, request: Request):
    limited = rate_limit_response(request, "reset", 5, "Too many password reset attempts. Wait a minute and try again.")
    if limited:
        return limited

    if supabase_config().configured:
        await sb_update_user(payload.token, {"password": payload.new_password})
        return {"detail": "Password updated. You can now sign in with your new password."}

    user_id = consume_auth_token(payload.token, "reset_password")
    if not user_id:
        raise HTTPException(status_code=400, detail="That reset token is invalid or has expired.")

    pw_hash = hash_password(payload.new_password)
    now = iso_now()
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
            (pw_hash, now, user_id),
        )
    revoke_all_user_sessions(user_id)
    return {"detail": "Password updated. You can now sign in with your new password."}


@app.post("/api/auth/verify-email")
async def auth_verify_email(payload: VerifyEmailRequest, request: Request):
    limited = rate_limit_response(request, "verify", 10, "Too many verification attempts. Wait a minute and try again.")
    if limited:
        return limited

    user_id = consume_auth_token(payload.token, "verify_email")
    if not user_id:
        raise HTTPException(status_code=400, detail="That verification token is invalid or has expired.")

    with get_db() as conn:
        conn.execute(
            "UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?",
            (iso_now(), user_id),
        )
    return {"detail": "Email address verified."}


@app.post("/api/auth/resend-verification")
async def auth_resend_verification(request: Request, user: AuthenticatedUser = Depends(require_user)):
    limited = rate_limit_response(request, "resend", 4, "Please wait a minute before requesting another verification token.")
    if limited:
        return limited

    if supabase_config().configured:
        origin = str(request.base_url).rstrip("/")
        await sb_resend_signup(user.email, redirect_to=origin)
        return {"detail": "Verification email sent. Check your inbox."}

    token = create_auth_token(user.id, "verify_email")
    body: dict[str, Any] = {"detail": "Verification token generated."}
    if is_local_dev(request):
        body["dev_verify_token"] = token
    return body


@app.patch("/api/auth/profile")
async def auth_update_profile(
    payload: UpdateProfileRequest,
    user: AuthenticatedUser = Depends(require_user),
):
    if supabase_config().configured:
        updated = await sb_update_user(user.access_token, {"data": {"name": payload.name}})
        meta = updated.get("user_metadata") or {}
        return {
            "user": {
                "id": user.id,
                "email": user.email,
                "name": str(meta.get("name") or payload.name),
                "email_verified": bool(updated.get("email_confirmed_at") or user.email_verified),
                "created_at": user.created_at,
            }
        }

    now = iso_now()
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET name = ?, updated_at = ? WHERE id = ?",
            (payload.name, now, user.id),
        )
        row = conn.execute(
            "SELECT id, email, name, email_verified, created_at FROM users WHERE id = ?",
            (user.id,),
        ).fetchone()
    return {"user": _user_payload(dict(row))}


@app.post("/api/auth/change-password")
async def auth_change_password(
    payload: ChangePasswordRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_user),
):
    if supabase_config().configured:
        await sb_login(user.email, payload.current_password)
        await sb_update_user(user.access_token, {"password": payload.new_password})
        sb_res = await sb_login(user.email, payload.new_password)
        csrf_token = secrets.token_urlsafe(24)
        response = SafeJSONResponse(
            status_code=200,
            content={"detail": "Password changed.", "csrf_token": csrf_token},
        )
        set_supabase_cookies(
            response,
            str(sb_res["access_token"]),
            str(sb_res["refresh_token"]),
            csrf_token,
            request,
        )
        return response
    with get_db() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user.id,)).fetchone()
    if not row or not verify_password(payload.current_password, str(row["password_hash"])):
        raise HTTPException(status_code=401, detail="Current password is incorrect.")

    pw_hash = hash_password(payload.new_password)
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
            (pw_hash, iso_now(), user.id),
        )
    revoke_all_user_sessions(user.id)
    raw_session, csrf_token = create_session(user.id)
    response = SafeJSONResponse(
        status_code=200,
        content={"detail": "Password changed.", "csrf_token": csrf_token},
    )
    set_session_cookie(response, raw_session, request)
    return response


@app.post("/api/auth/delete-account")
async def auth_delete_account(
    payload: DeleteAccountRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_user),
):
    if supabase_config().configured:
        await sb_login(user.email, payload.password)
        await sb_delete_user(user.id)
        response = SafeJSONResponse(status_code=200, content={"ok": True})
        clear_session_cookie(response, request)
        return response
    with get_db() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user.id,)).fetchone()
        if not row or not verify_password(payload.password, str(row["password_hash"])):
            raise HTTPException(status_code=401, detail="Password is incorrect.")
        conn.execute("DELETE FROM users WHERE id = ?", (user.id,))

    response = SafeJSONResponse(status_code=200, content={"ok": True})
    clear_session_cookie(response, request)
    return response


@app.get("/api/history")
async def list_history(
    q: str = Query(default="", max_length=120),
    filter_by: str = Query(default="all", alias="filter"),
    sort: str = Query(default="newest"),
    user: AuthenticatedUser = Depends(require_user),
):
    if supabase_config().configured:
        rows = await sb_list_briefs(user.access_token, q, filter_by, sort)
        return {"items": rows}

    order = "ASC" if sort == "oldest" else "DESC"
    conditions = ["user_id = ?"]
    params: list[Any] = [user.id]

    search = q.strip()
    if search:
        like = f"%{search}%"
        conditions.append("(title LIKE ? OR original_text LIKE ?)")
        params.extend([like, like])

    if filter_by == "missing":
        conditions.append("missing_count > 0")
    elif filter_by == "confirmed":
        conditions.append("missing_count = 0 AND unclear_count = 0 AND confirmed_count > 0")

    where_sql = " AND ".join(conditions)
    with get_db() as conn:
        rows = conn.execute(
            f"""
            SELECT id, title, original_text, confirmed_count, unclear_count, missing_count, created_at, updated_at
            FROM briefs
            WHERE {where_sql}
            ORDER BY updated_at {order}
            LIMIT 100
            """,
            params,
        ).fetchall()

    return {"items": [dict(row) for row in rows]}


@app.post("/api/history", status_code=201)
async def create_history(
    payload: SaveBriefRequest,
    user: AuthenticatedUser = Depends(require_user),
):
    brief_id = await _save_brief_record(
        user,
        payload.original_text,
        payload.brief,
        [turn.model_dump() for turn in payload.voice_history],
        payload.title,
    )
    return {"id": brief_id}


@app.get("/api/history/{brief_id}")
async def get_history_item(brief_id: str, user: AuthenticatedUser = Depends(require_user)):
    if supabase_config().configured:
        row = await sb_get_brief(user.access_token, brief_id)
        if not row:
            raise HTTPException(status_code=404, detail="Saved brief not found.")
        return {
            "id": row["id"],
            "title": row["title"],
            "original_text": row["original_text"],
            "brief": row["brief_json"],
            "voice_history": row["voice_history_json"] or [],
            "confirmed_count": row["confirmed_count"],
            "unclear_count": row["unclear_count"],
            "missing_count": row["missing_count"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    with get_db() as conn:
        row = conn.execute(
            """
            SELECT id, title, original_text, brief_json, voice_history_json,
                   confirmed_count, unclear_count, missing_count, created_at, updated_at
            FROM briefs
            WHERE id = ? AND user_id = ?
            """,
            (brief_id, user.id),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Saved brief not found.")
    return {
        "id": row["id"],
        "title": row["title"],
        "original_text": row["original_text"],
        "brief": json.loads(row["brief_json"]),
        "voice_history": json.loads(row["voice_history_json"]),
        "confirmed_count": row["confirmed_count"],
        "unclear_count": row["unclear_count"],
        "missing_count": row["missing_count"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@app.patch("/api/history/{brief_id}")
async def update_history_item(
    brief_id: str,
    payload: UpdateBriefRequest,
    user: AuthenticatedUser = Depends(require_user),
):
    if supabase_config().configured:
        existing = await sb_get_brief(user.access_token, brief_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Saved brief not found.")
        final_title = _derive_title(payload.brief, str(existing["original_text"]), payload.title)
        now = iso_now()
        patch: dict[str, Any] = {
            "title": final_title,
            "brief_json": payload.brief.model_dump(),
            "confirmed_count": len(payload.brief.confirmed),
            "unclear_count": len(payload.brief.unclear),
            "missing_count": len(payload.brief.missing),
            "updated_at": now,
        }
        if payload.voice_history is not None:
            patch["voice_history_json"] = [turn.model_dump() for turn in payload.voice_history]
        updated = await sb_update_brief(user.access_token, brief_id, patch)
        if not updated:
            raise HTTPException(status_code=404, detail="Saved brief not found.")
        return {"id": brief_id, "updated_at": now}

    with get_db() as conn:
        existing = conn.execute(
            "SELECT original_text, title, voice_history_json FROM briefs WHERE id = ? AND user_id = ?",
            (brief_id, user.id),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Saved brief not found.")

        final_title = _derive_title(payload.brief, str(existing["original_text"]), payload.title)
        voice_json = (
            json.dumps([turn.model_dump() for turn in payload.voice_history], ensure_ascii=False)
            if payload.voice_history is not None
            else str(existing["voice_history_json"])
        )
        now = iso_now()
        conn.execute(
            """
            UPDATE briefs
            SET title = ?, brief_json = ?, voice_history_json = ?,
                confirmed_count = ?, unclear_count = ?, missing_count = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
            """,
            (
                final_title,
                json.dumps(payload.brief.model_dump(), ensure_ascii=False),
                voice_json,
                len(payload.brief.confirmed),
                len(payload.brief.unclear),
                len(payload.brief.missing),
                now,
                brief_id,
                user.id,
            ),
        )
    return {"id": brief_id, "updated_at": now}


@app.delete("/api/history/{brief_id}")
async def delete_history_item(brief_id: str, user: AuthenticatedUser = Depends(require_user)):
    if supabase_config().configured:
        deleted = await sb_delete_brief(user.access_token, brief_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Saved brief not found.")
        return {"ok": True}

    with get_db() as conn:
        cursor = conn.execute(
            "DELETE FROM briefs WHERE id = ? AND user_id = ?",
            (brief_id, user.id),
        )
    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Saved brief not found.")
    return {"ok": True}


@app.post("/api/export/pdf")
async def export_pdf(
    payload: PdfExportRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_user),
):
    limited = rate_limit_response(request, "pdf", 20, "Too many PDF exports in a minute. Please wait a moment.")
    if limited:
        return limited

    title = _derive_title(payload.brief, payload.original_text, payload.title)
    pdf_bytes = build_brief_pdf(payload.brief, payload.original_text, title)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="BriefReady-Project-Brief.pdf"',
            "Cache-Control": "no-store",
        },
    )


@app.post("/api/generate")
async def generate(
    payload: GenerateRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_user),
):
    limited = rate_limit_response(request, "generate", 8, "Too many briefs in a minute. Give it a moment and try again.")
    if limited:
        return limited

    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Enter a client request first.")
    if len(text) > 3000:
        raise HTTPException(status_code=400, detail="The request is too long. Keep it under 3,000 characters.")

    brief = await generate_brief(text)
    history_id = await _save_brief_record(user, text, brief)
    result = brief.model_dump()
    result["history_id"] = history_id
    return result


@app.post("/api/dictate")
async def dictate(
    request: Request,
    audio: UploadFile = File(...),
    user: AuthenticatedUser = Depends(require_user),
):
    limited = rate_limit_response(request, "dictate", 20, "Too many dictation requests. Give it a moment and try again.")
    if limited:
        return limited

    data = await audio.read()
    await audio.close()
    if not data:
        raise HTTPException(status_code=400, detail="Record some audio first.")
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Recording is too large. Keep it under 5 MB.")

    content_type = (audio.content_type or "audio/webm").split(";")[0].strip().lower()
    if content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported audio format.")
    transcript = await transcribe_dictation(data, audio.filename or "dictation.webm", content_type)
    return {"transcript": transcript}


@app.post("/api/voice/turn", response_model=VoiceTurnResponse)
async def voice(
    payload: VoiceTurnRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_user),
):
    limited = rate_limit_response(request, "voice", 45, "That is a lot of turns in one minute. Pause for a moment, then continue.")
    if limited:
        return limited

    corpus = build_corpus(payload.brief, payload.history, payload.utterance)
    result = await voice_turn(payload.brief, payload.history, payload.utterance, corpus)
    valid, rejected = verify_patches(result.patches, corpus, payload.brief)

    reply = result.reply.strip()
    if rejected and valid:
        reply = f"{reply} I ignored one detail that did not match your exact words."
    elif rejected and not valid:
        reply = "I couldn't match that to your exact words, so I haven't changed the brief. Could you say it again?"

    valid_ids = {
        item.id for item in [*payload.brief.confirmed, *payload.brief.unclear, *payload.brief.missing]
    }
    next_item_id = result.next_item_id
    if next_item_id and next_item_id not in valid_ids:
        next_item_id = None

    return VoiceTurnResponse(
        reply=reply,
        patches=valid,
        next_item_id=next_item_id,
        done=bool(result.done),
    )


@app.get("/api/voice/status")
async def voice_status():
    config = gnani_settings()
    return {
        "provider": "gnani",
        "configured": config.configured,
        "stt": config.configured,
        "tts": config.configured,
        "stt_model": config.stt_model if config.configured else None,
        "tts_model": config.tts_model if config.configured else None,
        "language": config.language,
    }


@app.post("/api/voice/stt")
async def voice_stt(
    request: Request,
    audio: UploadFile = File(...),
    language: str | None = Form(default=None),
    user: AuthenticatedUser = Depends(require_user),
):
    limited = rate_limit_response(request, "stt", 45, "Too many recordings in a minute. Pause for a moment, then continue.")
    if limited:
        return limited

    if not gnani_settings().configured:
        return JSONResponse(
            status_code=503,
            content={"detail": "Gnani voice is not configured. Falling back to the browser."},
        )

    data = await audio.read()
    await audio.close()
    if not data:
        raise HTTPException(status_code=400, detail="Record a short answer first.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="That recording is too long. Keep answers under 30 seconds.",
        )

    content_type = (audio.content_type or "audio/wav").split(";")[0].strip().lower()
    if content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported audio format.")

    transcript = await transcribe(
        data,
        audio.filename or "answer.wav",
        content_type,
        language,
    )
    return {"transcript": transcript}


@app.post("/api/voice/tts")
async def voice_tts(
    payload: SpeechRequest,
    request: Request,
    user: AuthenticatedUser = Depends(require_user),
):
    limited = rate_limit_response(request, "tts", 60, "Too many speak requests in a minute. Pause for a moment, then continue.")
    if limited:
        return limited

    if not gnani_settings().configured:
        return JSONResponse(
            status_code=503,
            content={"detail": "Gnani voice is not configured. Falling back to the browser."},
        )

    audio, media_type = await synthesize(payload.text, payload.language)
    return Response(
        content=audio,
        media_type=media_type,
        headers={"Cache-Control": "no-store"},
    )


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
