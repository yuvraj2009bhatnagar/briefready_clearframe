# BriefReady — Technical Report

## 1. Executive Summary

**BriefReady** is a full-stack web application that transforms an informal, ambiguous client message into a structured, quote-verified project brief. It separates clearly stated requirements from subjective/ambiguous statements and unstated project decisions, generates a deliverables checklist and client clarification questions, and guarantees that every quoted requirement appears verbatim in the original client request.

---

## 2. System Architecture

BriefReady uses a decoupled client-server architecture:

- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, and GSAP (`gsap`) with a **Smart Bento** layout, glassmorphic/claymorphic surfaces, and light/dark themes.
- **Backend (`backend/app/`)**: Python FastAPI service exposing REST endpoints, Pydantic schema validation, deterministic quote verification, rate limiting, security headers, and static SPA serving in production.
- **AI & Deterministic Pipeline**:
  - **Primary LLM**: Groq OpenAI-compatible Chat Completions API (`https://api.groq.com/openai/v1/chat/completions`, default model `openai/gpt-oss-120b`), configured via `GROQ_API_KEY` (or `LLM_API_KEY`).
  - **Deterministic Fallback (`analysis.py`)**: A local rule-based analyser that keeps the application functional when no API key is configured.
  - **Sample Mode (`sample.py`)**: Fixed, quote-verified sample brief for instant demos and offline resilience.

---

## 3. Core Data Flow & Verification Guarantee

1. **Input Capture (`InputScreen.tsx`)**:
   - Accepts up to **3,000 characters** of raw client text, optional browser Web Speech API dictation (Chrome/Edge), or a one-click sample request.
   - `Ctrl` / `Cmd + Enter` triggers `POST /api/generate`.

2. **Brief Generation (`backend/app/llm.py` & `prompts.py`)**:
   - Client text is wrapped inside `<client_request>` data delimiters with strict prompt-injection guardrails (`BRIEF_SYSTEM_PROMPT`).
   - Requests schema-only JSON (`response_format: {"type": "json_object"}` with automatic fallback retry if rejected).
   - Response is validated against the Pydantic `Brief` model (`models.py`).

3. **Quote Verification Pipeline (`backend/app/verification.py` & `frontend/src/lib/brief.ts`)**:
   - `clean_brief()` normalises whitespace and casing (`normalise()`) and checks every `Confirmed` and `Unclear` quote against the original client text (`quote_is_verified()`).
   - Items without a verbatim quote are automatically downgraded to `Missing` with an empty quote.
   - Deliverables are filtered to ensure traceability to `Confirmed` items (`_traceable_to_confirmed()`).
   - Every `Unclear` and `Missing` item is paired with a specific, answerable question (`fallback_question()` if omitted).
   - The frontend repeats `quoteIsVerified()` during inline editing so unverified quotes cannot be saved in the UI.

4. **Interactive Editing & Export (`ResultScreen.tsx`)**:
   - Inline editing, adding, deleting (with Undo toast), and reclassifying items across `Confirmed`, `Unclear`, and `Missing`.
   - Live `Scope clarity` counts (`ScoreSnapshot.tsx`) that jump to sections on click.
   - Checkable `Deliverables`, editable `Questions for the Client`, highlighted `Original Request`, and one-click Markdown / questions export with clipboard fallback (`CopyFallback.tsx`).

---

## 4. UI, Claymorphism & GSAP Animation System

- **Design System (`frontend/src/index.css`)**:
  - Combines **Glassmorphism** (`.glass-surface`) with **Claymorphism** (`.clay-tile`, `.clay-primary`, `.clay-cobalt`, `.clay-pill-mint`, `.clay-pill-amber`, `.clay-pill-crimson`, `.clay-pill-cobalt`) and **Neumorphic wells** (`.neu-well`, `.input-well`), supporting both light and dark themes persisted in `localStorage`.
- **GSAP Motion (`frontend/src/hooks/useGsapReveal.ts` & `AmbientBackground.tsx`)**:
  - Staggered entrance animations (`power3.out`) for hero elements and Smart Bento cards on `InputScreen` and `ResultScreen`.
  - Smooth organic floating drift on background ambient blobs in `AmbientBackground.tsx`.
  - Respects `prefers-reduced-motion: reduce` both in GSAP (`prefersReducedMotion()`) and CSS, and cleans up via `gsap.context()` on unmount.

---

## 5. Security, Privacy & Reliability

- **Server-Side Secrets**: `GROQ_API_KEY` is read exclusively on the backend and never exposed to the browser.
- **Zero Persistence**: No database, login, cookies, or saved request history; briefs exist only in the active browser tab.
- **XSS & HTML Safety**: `SafeJSONResponse` in `main.py` escapes `<`, `>`, and `&` in JSON responses; React escapes rendered text.
- **HTTP Security Headers**: Middleware sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy`.
- **Rate Limiting & Validation**: In-memory per-client rate limiter (`8` `/api/generate` requests/minute) and strict length caps (`3,000` characters).

---

## 6. API Surface

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check (`{"status": "ok"}`). |
| `POST` | `/api/generate` | Validates `{ "text": "..." }` and returns verified `Brief` JSON. |
| `GET` | `/api/docs` | Interactive OpenAPI (Swagger) documentation. |

---

## 7. Verification Summary

- **Backend Test Suite (`npm test`)**: `python -m pytest backend/tests -q` covers deterministic analysis, quote verification, Groq/OpenAI-compatible provider config and auth, input validation, and JSON/HTML safety.
- **Frontend Typecheck (`npm --prefix frontend run typecheck`)**: `tsc -b` verifies strict TypeScript types across all components and hooks.
- **Production Build (`npm run build`)**: Compiles TypeScript and bundles static assets into `frontend/dist/`, served directly by FastAPI via `npm start`.
