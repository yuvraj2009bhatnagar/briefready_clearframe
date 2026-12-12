# API Reference

All state-changing authenticated endpoints (`POST`, `PATCH`, `DELETE`) require an active `HttpOnly` session cookie and a matching `X-CSRF-Token` header.

## Health
- `GET /api/health` → `{"status": "ok"}`

## Authentication & Account
- `GET /api/auth/me` → `{"authenticated": bool, "user": User | null, "csrf_token": string | null}`
- `POST /api/auth/signup` → `{name, email, password}` → `201` (sets session cookies or returns `needs_email_verification: true`)
- `POST /api/auth/login` → `{email, password}` → `200` (sets session cookies)
- `POST /api/auth/logout` → `200` (revokes session & clears cookies)
- `GET /api/auth/github/url` → `{"url": string}` (Supabase GitHub OAuth URL)
- `POST /api/auth/oauth/exchange` → `{access_token, refresh_token}` → `200` (sets session cookies)
- `POST /api/auth/forgot-password` → `{email}` → `200`
- `POST /api/auth/reset-password` → `{token, new_password}` → `200`
- `POST /api/auth/verify-email` → `{token}` → `200`
- `POST /api/auth/resend-verification` → `200`
- `PATCH /api/auth/profile` → `{name}` → `200`
- `POST /api/auth/change-password` → `{current_password, new_password}` → `200`
- `POST /api/auth/delete-account` → `{password}` → `200` (deletes user and all briefs)

## Brief Generation & Dictation (Protected)
- `POST /api/generate` → `{text}` (1–3,000 chars) → Verified `Brief` JSON + `history_id` (rate limit: 8/min)
- `POST /api/dictate` → Multipart `audio` (<= 5 MB) → `{"transcript": string}` (rate limit: 20/min)
- `POST /api/export/pdf` → `{original_text, brief, title?}` → `application/pdf` binary (rate limit: 20/min)

## Persistent History (Protected)
- `GET /api/history?q=&filter=all|missing|confirmed&sort=newest|oldest` → `{"items": [...]}`
- `POST /api/history` → `{original_text, brief, voice_history?, title?}` → `201 {"id": string}`
- `GET /api/history/{brief_id}` → Full saved brief (`404` if not owned by user)
- `PATCH /api/history/{brief_id}` → `{brief, voice_history?, title?}` → `200`
- `DELETE /api/history/{brief_id}` → `200 {"ok": true}`

## Voice AI (Protected)
- `GET /api/voice/status` → Gnani STT/TTS configuration status
- `POST /api/voice/turn` → `{brief, history, utterance}` → `{reply, patches, next_item_id, done}` (rate limit: 45/min)
- `POST /api/voice/stt` → Multipart `audio` + optional `language` → `{"transcript": string}` (rate limit: 45/min)
- `POST /api/voice/tts` → `{text, language?}` → `audio/mpeg` binary (rate limit: 60/min)
