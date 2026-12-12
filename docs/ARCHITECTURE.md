# Architecture

## System Overview

BriefReady is a decoupled full-stack application with a React + TypeScript SPA frontend and a Python FastAPI backend.

```text
Browser (React + Vite)
  ├── Public Landing Page (InputScreen + browser/Whisper Dictate)
  ├── Feature-Gated Auth (AuthScreen: Email/Password + GitHub OAuth)
  ├── Brief Workspace (ResultScreen + VoiceModal + Client PDF Export)
  ├── Saved History (HistoryScreen) & Account Settings (AccountScreen)
  │
  ▼  HTTPS /api/* (HttpOnly Cookies + X-CSRF-Token)
FastAPI Backend (backend/app/main.py)
  ├── Auth & Session Layer (auth.py)
  ├── AI & Verification Pipeline (llm.py -> prompts.py -> verification.py / analysis.py)
  ├── Voice AI (voice_logic.py + optional voice_provider.py [Gnani])
  ├── PDF Export (pdf_export.py [ReportLab])
  └── Persistence (supabase_client.py [Supabase Auth + Postgres RLS] OR db.py [SQLite])
```

## Major Components

### Frontend (`frontend/src/`)
- **`App.tsx`**: Orchestrates screens (`input`, `auth`, `loading`, `result`, `error`, `history`, `account`), restores pending brief generation after authentication, handles OAuth redirect hashes, and debounces `PATCH /api/history/{id}` on edits.
- **`hooks/useSpeech.ts`**: Manages browser Web Speech API (`SpeechRecognition` / `speechSynthesis`), `MediaRecorder` + `/api/dictate` fallback for input dictation, and optional Gnani Prisma/Timbre audio for Voice AI.
- **`hooks/useGsapReveal.ts`**: Staggered GSAP entrance animations respecting `prefers-reduced-motion`.
- **`lib/brief.ts`**: Client-side CRUD, `tidyBrief()` (deadline/timeline deduplication and strict `question.about` mapping), quote verification, and Markdown export.

### Backend (`backend/app/`)
- **`main.py`**: FastAPI app, CORS, security headers (`CSP`, `nosniff`, `DENY`), `SafeJSONResponse`, per-client `RateLimiter`, and all `/api/*` routes.
- **`verification.py`**: `clean_brief()` normalises quotes, enforces verbatim quote presence in the source text, filters deliverables for traceability to `Confirmed` items, flags invalid dates/times (`find_invalid_dates_and_times()`), and pairs every `Unclear`/`Missing` item with a question.
- **`analysis.py`**: Deterministic local analyser used when no LLM API key is configured.
- **`llm.py`**: Async `httpx` client for OpenAI-compatible chat completions (`generate_brief`, `voice_turn`) and audio transcriptions (`transcribe_dictation`).
- **`pdf_export.py`**: Generates multi-page client-ready PDFs in memory using `reportlab`.
