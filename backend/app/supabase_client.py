from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import HTTPException


@dataclass(frozen=True)
class SupabaseConfig:
    url: str
    anon_key: str
    service_role_key: str

    @property
    def configured(self) -> bool:
        return bool(self.url and self.anon_key)

    @property
    def auth_url(self) -> str:
        return f"{self.url}/auth/v1"

    @property
    def rest_url(self) -> str:
        return f"{self.url}/rest/v1"


def supabase_config() -> SupabaseConfig:
    return SupabaseConfig(
        url=(os.getenv("SUPABASE_URL") or "").strip().rstrip("/"),
        anon_key=(os.getenv("SUPABASE_ANON_KEY") or "").strip(),
        service_role_key=(os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip(),
    )


def _anon_headers(access_token: str | None = None) -> dict[str, str]:
    cfg = supabase_config()
    headers = {
        "apikey": cfg.anon_key,
        "Content-Type": "application/json",
    }
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    return headers


def _service_headers() -> dict[str, str]:
    cfg = supabase_config()
    if not cfg.service_role_key:
        raise HTTPException(status_code=503, detail="Account deletion service key is not configured.")
    return {
        "apikey": cfg.service_role_key,
        "Authorization": f"Bearer {cfg.service_role_key}",
        "Content-Type": "application/json",
    }


def _extract_error(response: httpx.Response, fallback: str) -> str:
    try:
        data = response.json()
        for key in ("msg", "error_description", "message", "error", "hint"):
            val = data.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
    except ValueError:
        pass
    return fallback


def sb_github_oauth_url(redirect_to: str) -> str:
    cfg = supabase_config()
    from urllib.parse import urlencode

    query = urlencode({"provider": "github", "redirect_to": redirect_to})
    return f"{cfg.auth_url}/authorize?{query}"


async def sb_signup(name: str, email: str, password: str, redirect_to: str | None = None) -> dict[str, Any]:
    cfg = supabase_config()
    payload: dict[str, Any] = {
        "email": email,
        "password": password,
        "data": {"name": name},
    }
    params = {"redirect_to": redirect_to} if redirect_to else None
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.post(
            f"{cfg.auth_url}/signup",
            headers=_anon_headers(),
            params=params,
            json=payload,
        )
    if res.status_code >= 400:
        msg = _extract_error(res, "Could not create account.")
        status = 409 if "already" in msg.lower() else 400
        raise HTTPException(status_code=status, detail=msg)
    return res.json()


async def sb_login(email: str, password: str) -> dict[str, Any]:
    cfg = supabase_config()
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.post(
            f"{cfg.auth_url}/token?grant_type=password",
            headers=_anon_headers(),
            json={"email": email, "password": password},
        )
    if res.status_code >= 400:
        msg = _extract_error(res, "Invalid email or password.")
        if "not confirmed" in msg.lower():
            msg = "Please confirm your email address first — check your inbox for the verification link."
        raise HTTPException(status_code=401, detail=msg)
    return res.json()


async def sb_refresh(refresh_token: str) -> dict[str, Any] | None:
    cfg = supabase_config()
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.post(
            f"{cfg.auth_url}/token?grant_type=refresh_token",
            headers=_anon_headers(),
            json={"refresh_token": refresh_token},
        )
    if res.status_code >= 400:
        return None
    return res.json()


async def sb_get_user(access_token: str) -> dict[str, Any] | None:
    cfg = supabase_config()
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.get(
            f"{cfg.auth_url}/user",
            headers=_anon_headers(access_token),
        )
    if res.status_code >= 400:
        return None
    return res.json()


async def sb_logout(access_token: str) -> None:
    cfg = supabase_config()
    async with httpx.AsyncClient(timeout=10) as client:
        await client.post(
            f"{cfg.auth_url}/logout",
            headers=_anon_headers(access_token),
        )


async def sb_recover(email: str, redirect_to: str | None = None) -> None:
    cfg = supabase_config()
    params = {"redirect_to": redirect_to} if redirect_to else None
    async with httpx.AsyncClient(timeout=15) as client:
        await client.post(
            f"{cfg.auth_url}/recover",
            headers=_anon_headers(),
            params=params,
            json={"email": email},
        )


async def sb_resend_signup(email: str, redirect_to: str | None = None) -> None:
    cfg = supabase_config()
    params = {"redirect_to": redirect_to} if redirect_to else None
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.post(
            f"{cfg.auth_url}/resend",
            headers=_anon_headers(),
            params=params,
            json={"type": "signup", "email": email},
        )
    if res.status_code >= 400:
        raise HTTPException(status_code=400, detail=_extract_error(res, "Could not resend verification email."))


async def sb_update_user(access_token: str, payload: dict[str, Any]) -> dict[str, Any]:
    cfg = supabase_config()
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.put(
            f"{cfg.auth_url}/user",
            headers=_anon_headers(access_token),
            json=payload,
        )
    if res.status_code >= 400:
        raise HTTPException(status_code=400, detail=_extract_error(res, "Could not update account."))
    return res.json()


async def sb_delete_user(user_id: str) -> None:
    cfg = supabase_config()
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.delete(
            f"{cfg.auth_url}/admin/users/{user_id}",
            headers=_service_headers(),
        )
    if res.status_code >= 400:
        raise HTTPException(status_code=500, detail=_extract_error(res, "Could not delete account."))


async def sb_insert_brief(access_token: str, row: dict[str, Any]) -> dict[str, Any]:
    cfg = supabase_config()
    headers = {**_anon_headers(access_token), "Prefer": "return=representation"}
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.post(f"{cfg.rest_url}/briefs", headers=headers, json=row)
    if res.status_code >= 400:
        raise HTTPException(status_code=502, detail=_extract_error(res, "Could not save brief to Supabase."))
    data = res.json()
    return data[0] if isinstance(data, list) and data else data


async def sb_list_briefs(
    access_token: str,
    q: str,
    filter_by: str,
    sort: str,
) -> list[dict[str, Any]]:
    cfg = supabase_config()
    params: list[tuple[str, str]] = [
        (
            "select",
            "id,title,original_text,confirmed_count,unclear_count,missing_count,created_at,updated_at",
        ),
        ("order", f"updated_at.{'asc' if sort == 'oldest' else 'desc'}"),
        ("limit", "100"),
    ]
    clean_q = q.strip()
    if clean_q:
        safe = clean_q.replace("*", "").replace(",", " ")
        params.append(("or", f"(title.ilike.*{safe}*,original_text.ilike.*{safe}*)"))
    if filter_by == "missing":
        params.append(("missing_count", "gt.0"))
    elif filter_by == "confirmed":
        params.append(("missing_count", "eq.0"))
        params.append(("unclear_count", "eq.0"))
        params.append(("confirmed_count", "gt.0"))

    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.get(f"{cfg.rest_url}/briefs", headers=_anon_headers(access_token), params=params)
    if res.status_code >= 400:
        raise HTTPException(status_code=502, detail=_extract_error(res, "Could not load saved briefs."))
    return res.json()


async def sb_get_brief(access_token: str, brief_id: str) -> dict[str, Any] | None:
    cfg = supabase_config()
    params = {
        "id": f"eq.{brief_id}",
        "select": "id,title,original_text,brief_json,voice_history_json,confirmed_count,unclear_count,missing_count,created_at,updated_at",
    }
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.get(f"{cfg.rest_url}/briefs", headers=_anon_headers(access_token), params=params)
    if res.status_code >= 400:
        return None
    rows = res.json()
    return rows[0] if rows else None


async def sb_update_brief(access_token: str, brief_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    cfg = supabase_config()
    headers = {**_anon_headers(access_token), "Prefer": "return=representation"}
    params = {"id": f"eq.{brief_id}"}
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.patch(f"{cfg.rest_url}/briefs", headers=headers, params=params, json=patch)
    if res.status_code >= 400:
        return None
    rows = res.json()
    return rows[0] if rows else None


async def sb_delete_brief(access_token: str, brief_id: str) -> bool:
    cfg = supabase_config()
    headers = {**_anon_headers(access_token), "Prefer": "return=representation"}
    params = {"id": f"eq.{brief_id}"}
    async with httpx.AsyncClient(timeout=15) as client:
        res = await client.delete(f"{cfg.rest_url}/briefs", headers=headers, params=params)
    if res.status_code >= 400:
        return False
    rows = res.json()
    return bool(rows)
