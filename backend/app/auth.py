from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request, Response

from .db import get_db
from .supabase_client import sb_get_user, sb_refresh, supabase_config

SESSION_COOKIE = "briefready_session"
SB_ACCESS_COOKIE = "briefready_sb_access"
SB_REFRESH_COOKIE = "briefready_sb_refresh"
SB_CSRF_COOKIE = "briefready_sb_csrf"
SESSION_TTL_DAYS = 7
RESET_TOKEN_MINUTES = 15
VERIFY_TOKEN_HOURS = 24


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str
    name: str
    email_verified: bool
    created_at: str
    session_id: str
    csrf_token: str
    access_token: str = ""


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, salt_hex, digest_hex = stored.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except ValueError:
        return False
    actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return hmac.compare_digest(actual, expected)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def is_https_request(request: Request) -> bool:
    forwarded = request.headers.get("x-forwarded-proto", "").lower()
    return request.url.scheme == "https" or forwarded == "https"


def set_session_cookie(response: Response, raw_token: str, request: Request) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=is_https_request(request),
        max_age=SESSION_TTL_DAYS * 24 * 60 * 60,
        path="/",
    )


def clear_session_cookie(response: Response, request: Request) -> None:
    for cookie_name in (SESSION_COOKIE, SB_ACCESS_COOKIE, SB_REFRESH_COOKIE, SB_CSRF_COOKIE):
        response.delete_cookie(
            key=cookie_name,
            httponly=True,
            samesite="lax",
            secure=is_https_request(request),
            path="/",
        )


def set_supabase_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
    csrf_token: str,
    request: Request,
) -> None:
    secure = is_https_request(request)
    max_age = SESSION_TTL_DAYS * 24 * 60 * 60
    for key, val in (
        (SB_ACCESS_COOKIE, access_token),
        (SB_REFRESH_COOKIE, refresh_token),
        (SB_CSRF_COOKIE, csrf_token),
    ):
        response.set_cookie(
            key=key,
            value=val,
            httponly=True,
            samesite="lax",
            secure=secure,
            max_age=max_age,
            path="/",
        )


def create_session(user_id: str) -> tuple[str, str]:
    session_id = str(uuid.uuid4())
    raw_token = secrets.token_urlsafe(32)
    csrf_token = secrets.token_urlsafe(24)
    now = utc_now()
    expires = now + timedelta(days=SESSION_TTL_DAYS)
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO sessions (id, user_id, token_hash, csrf_token, expires_at, revoked, created_at)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """,
            (session_id, user_id, hash_token(raw_token), csrf_token, expires.isoformat(), now.isoformat()),
        )
    return raw_token, csrf_token


def revoke_session(session_id: str) -> None:
    with get_db() as conn:
        conn.execute("UPDATE sessions SET revoked = 1 WHERE id = ?", (session_id,))


def revoke_all_user_sessions(user_id: str) -> None:
    with get_db() as conn:
        conn.execute("UPDATE sessions SET revoked = 1 WHERE user_id = ?", (user_id,))


def create_auth_token(user_id: str, kind: str) -> str:
    raw_token = secrets.token_urlsafe(24)
    now = utc_now()
    delta = timedelta(minutes=RESET_TOKEN_MINUTES) if kind == "reset_password" else timedelta(hours=VERIFY_TOKEN_HOURS)
    expires = now + delta
    with get_db() as conn:
        conn.execute(
            "UPDATE auth_tokens SET used = 1 WHERE user_id = ? AND kind = ? AND used = 0",
            (user_id, kind),
        )
        conn.execute(
            """
            INSERT INTO auth_tokens (id, user_id, kind, token_hash, expires_at, used, created_at)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """,
            (str(uuid.uuid4()), user_id, kind, hash_token(raw_token), expires.isoformat(), now.isoformat()),
        )
    return raw_token


def consume_auth_token(raw_token: str, kind: str) -> str | None:
    token_h = hash_token(raw_token.strip())
    now_iso = iso_now()
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT id, user_id, expires_at, used
            FROM auth_tokens
            WHERE token_hash = ? AND kind = ?
            """,
            (token_h, kind),
        ).fetchone()
        if not row or row["used"] != 0 or row["expires_at"] <= now_iso:
            return None
        conn.execute("UPDATE auth_tokens SET used = 1 WHERE id = ?", (row["id"],))
        return str(row["user_id"])


def get_optional_user(request: Request) -> AuthenticatedUser | None:
    raw_token = request.cookies.get(SESSION_COOKIE)
    if not raw_token:
        return None
    token_h = hash_token(raw_token)
    now_iso = iso_now()
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT
                u.id AS user_id,
                u.email AS email,
                u.name AS name,
                u.email_verified AS email_verified,
                u.created_at AS created_at,
                s.id AS session_id,
                s.csrf_token AS csrf_token,
                s.expires_at AS expires_at,
                s.revoked AS revoked
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
            """,
            (token_h,),
        ).fetchone()
        if not row or row["revoked"] != 0 or row["expires_at"] <= now_iso:
            return None
        return AuthenticatedUser(
            id=str(row["user_id"]),
            email=str(row["email"]),
            name=str(row["name"]),
            email_verified=bool(row["email_verified"]),
            created_at=str(row["created_at"]),
            session_id=str(row["session_id"]),
            csrf_token=str(row["csrf_token"]),
        )


async def get_optional_user_async(
    request: Request,
    response: Response | None = None,
) -> AuthenticatedUser | None:
    if not supabase_config().configured:
        return get_optional_user(request)

    access_token = request.cookies.get(SB_ACCESS_COOKIE) or ""
    refresh_token = request.cookies.get(SB_REFRESH_COOKIE) or ""
    csrf_token = request.cookies.get(SB_CSRF_COOKIE) or secrets.token_urlsafe(24)

    sb_user = await sb_get_user(access_token) if access_token else None
    if not sb_user and refresh_token:
        refreshed = await sb_refresh(refresh_token)
        if refreshed and refreshed.get("access_token"):
            access_token = str(refreshed["access_token"])
            refresh_token = str(refreshed.get("refresh_token") or refresh_token)
            sb_user = refreshed.get("user") or await sb_get_user(access_token)
            if response is not None and sb_user:
                set_supabase_cookies(response, access_token, refresh_token, csrf_token, request)

    if not sb_user:
        return None

    meta = sb_user.get("user_metadata") or {}
    email = str(sb_user.get("email") or "")
    name = str(meta.get("name") or email.split("@")[0] or "User")
    return AuthenticatedUser(
        id=str(sb_user["id"]),
        email=email,
        name=name,
        email_verified=bool(sb_user.get("email_confirmed_at")),
        created_at=str(sb_user.get("created_at") or iso_now()),
        session_id="",
        csrf_token=csrf_token,
        access_token=access_token,
    )


async def require_user(request: Request) -> AuthenticatedUser:
    user = await get_optional_user_async(request)
    if not user:
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        header_csrf = request.headers.get("x-csrf-token", "")
        if not header_csrf or not hmac.compare_digest(header_csrf, user.csrf_token):
            raise HTTPException(status_code=403, detail="Invalid or missing security token. Refresh and try again.")
    return user


def is_local_dev(request: Request) -> bool:
    if os.getenv("VERCEL") == "1":
        return False
    host = (request.client.host if request.client else "") or ""
    return host in ("127.0.0.1", "::1", "testclient", "localhost")
