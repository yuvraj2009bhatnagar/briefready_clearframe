# Technical Report

## 1. Design Decisions

- **Server-Side Verification Over Raw LLM Output**: LLM responses are never trusted directly. Every `Confirmed` and `Unclear` quote is checked verbatim against the client's original text (`quote_is_verified()`), deliverables are checked for token overlap with `Confirmed` items (`_traceable_to_confirmed()`), and invalid dates/times are deterministically moved to `Unclear`.
- **Dual Persistence Mode (Supabase + SQLite Fallback)**:
  - In production (when `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set), FastAPI proxies Supabase Auth and PostgREST using the user's own JWT in `HttpOnly` cookies so PostgreSQL **Row Level Security (RLS)** enforces data isolation at the database layer.
  - In local development or `pytest` (when `SUPABASE_URL` is unset), BriefReady automatically uses SQLite (`data/briefready.db`) with `scrypt` password hashing and `HttpOnly` session + CSRF cookies.
- **Feature-Gated Authentication**: Visitors land directly on `InputScreen` without a forced login wall. Authentication is triggered only when generating a brief, and the pending request is preserved in `sessionStorage` across both email/password and GitHub OAuth redirects.
- **Graceful Fallbacks**:
  - No LLM key → `analyse_locally()` and `local_voice_turn()`.
  - No `GNANI_API_KEY` → Browser Web Speech API + `/api/dictate` (Whisper) + `speechSynthesis`.

## 2. Security Controls

- **Zero Client-Side Secrets**: `GROQ_API_KEY`, `LLM_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, and `GNANI_API_KEY` are read only on the backend.
- **Session & CSRF Protection**: Sessions use `HttpOnly`, `SameSite=Lax` (`Secure` over HTTPS) cookies. State-changing requests (`POST`, `PATCH`, `DELETE`) require a matching `X-CSRF-Token` header.
- **Prompt Injection & XSS Mitigation**: Client text is isolated in `<client_request>` / `<utterance>` data tags; `SafeJSONResponse` escapes `<`, `>`, `&` in JSON; PDF generation escapes all text via `xml.sax.saxutils.escape()`.
- **Rate Limiting**: In-memory per-client rate limiting on auth, brief generation, dictation, PDF export, and voice endpoints.
