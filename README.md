# BriefReady

BriefReady turns an informal, vague client message into a structured, quote-verified project brief. It separates what the client clearly stated from what is still ambiguous and what decisions are still missing—and verifies every quoted requirement character-for-character against the client's exact words.

---

## Problem Statement & Purpose

Freelancers, agencies, and product teams routinely receive unstructured client requests over email, chat, or voice notes (for example: *"Build a modern website for my bakery. Keep it simple and finish quickly."*). Missing deadlines, unstated budgets, and subjective wording lead to scope creep and misunderstandings.

BriefReady solves this by:
- Extracting **Confirmed Requirements** backed by verbatim client quotes.
- Flagging **Unclear / To Be Confirmed** points and invalid dates/times.
- Surfacing **Missing Decisions** that the project needs before work starts.
- Generating a traceable **Deliverables Checklist** and **Questions for the Client**.
- Allowing interactive **Voice AI** clarification, inline editing, persistent account history, and client-ready **PDF** / Markdown exports.

---

## Key Features

- **Public Landing Page & Feature-Gated Auth**: Visitors can explore the landing page and draft a request immediately; authentication is prompted when generating a brief and resumes the pending request automatically.
- **Email/Password & GitHub OAuth Authentication**: Sign up, sign in, email verification, forgot/reset password, profile management, and account deletion backed by Supabase Auth (or local SQLite in offline/dev mode).
- **Quote-Verified Brief Generation**: Powered by an OpenAI-compatible LLM (configured for Google Gemini `gemini-flash-latest` or Groq) with a deterministic local analyser fallback when no API key is set.
- **Date & Time Validation**: Automatically flags impossible calendar dates (e.g., `February 30`, `2026-02-29`, `31/04/2026`) and invalid clock times (`25:00`, `13:00 PM`) in **Unclear**.
- **Voice AI Clarification**: Interactive voice modal (`VoiceModal`) with **Gnani AI** (Prisma v3.0 STT / Timbre v3.0 TTS) and browser Web Speech fallback, live **Auto-fill**, and one-click **Undo**.
- **Voice Dictation (`Dictate`)**: Continuous browser Web Speech API dictation on the input box with automatic `MediaRecorder` + Whisper (`/api/dictate`) fallback.
- **Persistent Brief History**: Automatically saves generated briefs and inline edits per user account with search, filtering, sorting, reopen, and delete.
- **Client-Ready Exports**: Download a structured multi-section **PDF** (`/api/export/pdf` or client-side summary PDF) or copy clean Markdown / client questions.
- **Light & Dark Themes**: Claymorphism + Glassmorphism UI with GSAP entrance/ambient animations (respecting `prefers-reduced-motion`).

---

## How It Works

1. **Paste or Dictate**: Enter up to 3,000 characters of a client request (or load the sample request).
2. **Authenticate (if not signed in)**: Sign in with Email/Password or GitHub; BriefReady automatically resumes brief generation.
3. **Review & Refine**: Inspect **Confirmed**, **Unclear**, **Missing**, **Deliverables**, **Questions**, and **Original Request** highlights. Edit inline or use **Voice AI** to resolve open items.
4. **Export & Save**: Changes auto-save to your account history; export as a client-ready **PDF** or Markdown.

---

## Tech Stack & Architecture

- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS, GSAP (`gsap`), Lucide Icons, `@react-pdf/renderer`.
- **Backend**: Python FastAPI, Pydantic v2, `httpx`, `python-dotenv`, `python-multipart`, `reportlab`.
- **Database & Auth**: Supabase Auth + Supabase PostgreSQL with Row Level Security (RLS), with local SQLite (`data/briefready.db`) fallback when `SUPABASE_URL` is unset.
- **Deployment**: Vercel (`vercel.json` + `api/index.py`).

For deeper details, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/TECHNICAL_REPORT.md](docs/TECHNICAL_REPORT.md).

---

## Directory Structure

```text
Briefready/
├── api/
│   └── index.py                 # Vercel serverless FastAPI entrypoint
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, routes, rate limits, security headers
│   │   ├── auth.py              # Cookie sessions, CSRF, scrypt hashing, Supabase JWT
│   │   ├── db.py                # SQLite schema & connection helper (local/test fallback)
│   │   ├── supabase_client.py   # Supabase Auth & PostgREST (RLS) async client
│   │   ├── llm.py               # OpenAI-compatible LLM & Whisper dictation client
│   │   ├── prompts.py           # System prompts for brief & voice analysis
│   │   ├── verification.py      # Quote, traceability, & date/time validation
│   │   ├── analysis.py          # Deterministic local brief analyser
│   │   ├── voice_logic.py       # Local voice turn & patch verification
│   │   ├── voice_provider.py    # Gnani Prisma STT & Timbre TTS client
│   │   ├── pdf_export.py        # ReportLab client-ready PDF generator
│   │   ├── models.py            # Pydantic request/response schemas
│   │   └── sample.py            # Built-in sample request & brief
│   ├── tests/                   # Pytest suite (API, auth/history, pipeline, providers, voice)
│   └── requirements.txt         # Python dependencies
├── frontend/
│   ├── public/                  # Static assets (BriefReady.png favicon)
│   ├── src/
│   │   ├── components/          # UI screens, Smart Bento cards, Voice AI, Auth, History
│   │   ├── hooks/               # useSpeech (STT/TTS/dictation), useGsapReveal
│   │   ├── lib/                 # api.ts, brief.ts, audio.ts, clipboard.ts
│   │   ├── utils/               # Client PDF summary builder
│   │   ├── App.tsx              # Screen & auth orchestration
│   │   └── index.css            # Light/dark theme, Claymorphism & Glassmorphism styles
│   ├── tests/                   # Node test suite (brief.test.ts, buildClientSummary.test.ts)
│   └── package.json
├── docs/                        # Detailed technical documentation
├── supabase/
│   └── schema.sql               # Supabase Postgres table & RLS policies
├── .env.example                 # Safe environment variable template
├── package.json                 # Root scripts (dev, build, start, test)
├── requirements.txt             # Root Python dependencies for Vercel
└── vercel.json                  # Vercel build & SPA/API routing config
```

---

## Prerequisites

- **Node.js** 18+ and **npm**
- **Python** 3.11+ (tested on Python 3.14)

---

## Installation & Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/yuvraj2009bhatnagar/briefready_clearframe.git
   cd briefready_clearframe
   ```

2. **Install Node.js dependencies**
   ```bash
   npm install
   npm --prefix frontend install
   ```

3. **Create a Python virtual environment & install dependencies**
   ```bash
   python -m venv .venv
   # Windows:
   .venv\Scripts\activate
   # macOS / Linux:
   # source .venv/bin/activate
   pip install -r backend/requirements.txt
   ```

4. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` with your credentials (see [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md)).

---

## Database & Authentication Setup

- **Local / Offline Mode**: Leave `SUPABASE_URL` blank in `.env`. BriefReady automatically creates and uses `data/briefready.db` (SQLite) on startup.
- **Production / Supabase Mode**:
  1. Create a project at [supabase.com](https://supabase.com).
  2. Open **SQL Editor → New Query**, paste [supabase/schema.sql](supabase/schema.sql), and click **Run** to create `public.briefs` and Row Level Security policies.
  3. In **Authentication → URL Configuration → Redirect URLs**, add `http://localhost:5173` and your production URL.
  4. *(Optional)* To enable **Continue with GitHub**, configure your GitHub OAuth Client ID and Client Secret in **Authentication → Providers → GitHub** with callback `https://<your-project-ref>.supabase.co/auth/v1/callback`.

See [docs/DATABASE.md](docs/DATABASE.md) for full schema and RLS details.

---

## Running in Development

```bash
npm run dev
```

- **Frontend (Vite)**: `http://localhost:5173` (proxies `/api` to FastAPI)
- **Backend (FastAPI)**: `http://127.0.0.1:8000`
- **OpenAPI Docs**: `http://127.0.0.1:8000/api/docs`

---

## Production Build & Deployment

```bash
npm run build
npm start
```

FastAPI serves the built `frontend/dist` bundle and `/api/*` from `http://127.0.0.1:8000`.

For **Vercel**, connect the repository (root directory `.`), add your environment variables from `.env.example` in **Project Settings → Environment Variables**, and deploy. `vercel.json` builds `frontend/dist` and routes `/api/*` to `api/index.py`.

---

## Running Tests

```bash
# Backend tests (pytest)
npm test

# Frontend typecheck
npm --prefix frontend run typecheck

# Frontend regression tests
node --test frontend/tests/brief.test.ts
npm --prefix frontend run test:client-summary
```

---

## Troubleshooting

- **`502 Bad Gateway` on `/api/generate`**: Check that `GROQ_API_KEY` (or `LLM_API_KEY`), `LLM_BASE_URL`, and `LLM_MODEL` are valid, or leave the key blank to use the local deterministic analyser. If using Supabase, ensure you ran the `GRANT` statement in [supabase/schema.sql](supabase/schema.sql).
- **`401 Unauthorized` after email signup**: Supabase requires email confirmation by default. Click the confirmation link in your inbox, or disable **Confirm email** in Supabase **Authentication → Providers → Email** for local testing.
- **Blank screen on Vercel**: Ensure `vercel.json` excludes `/assets/` and file extensions from the SPA rewrite (already configured in `vercel.json`).

---

## Documentation Index

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System architecture, components, and data flow.
- [docs/TECHNICAL_REPORT.md](docs/TECHNICAL_REPORT.md) — Design decisions, security controls, and implementation details.
- [docs/DATABASE.md](docs/DATABASE.md) — SQLite & Supabase PostgreSQL schema, RLS, and auth flows.
- [docs/API.md](docs/API.md) — REST API endpoints, request/response formats, and rate limits.
- [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) — Environment variables and provider setup.

---

## Contributing

1. Fork/branch from `main` and keep changes focused.
2. Run `npm test`, `npm --prefix frontend run typecheck`, and `node --test frontend/tests/brief.test.ts` before opening a PR.
3. Never commit `.env` files, API keys, or local `.db` files.
