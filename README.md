# BriefReady

BriefReady turns one vague client message into a clear, editable project brief. It separates what the client actually confirmed, what is still unclear, and what nobody has decided yet — and it checks every quote against the client's exact words.

The UI is the supplied **Smart Bento** concept, implemented as a real React app with a light and dark theme. Every visible control works: editing, reclassifying, adding, deleting, copying, voice review, and undo.

---

## Quick start

### 1. Install

```bash
npm install
npm --prefix frontend install
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
# source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 2. Run in development

```bash
npm run dev
```

- Web app: <http://localhost:5173>
- API: <http://127.0.0.1:8000>
- API docs: <http://127.0.0.1:8000/api/docs>

Vite proxies `/api` to FastAPI.

### 3. Run the production build

```bash
npm run build
npm start
```

Open <http://127.0.0.1:8000>. FastAPI serves the built SPA and the API from one origin.

---

## API keys: what is required?

**Nothing is required to run or demo BriefReady.**

| Capability | Needs a key? | Details |
| --- | --- | --- |
| Sample request | No | Returns a fixed, quote-verified sample brief. Works during AI outages. |
| Normal request analysis | No | Falls back to a deterministic local analyser when no Grok key is configured. |
| Better language quality | Optional | Set `GROK_API_KEY` (or `XAI_API_KEY`) to use xAI Grok through its OpenAI-compatible API. |
| Voice conversation (Gnani) | Optional | Set `GNANI_API_KEY` for server-side Prisma speech-to-text and Timbre text-to-speech. |
| Voice conversation (browser) | No | Without a Gnani key, Chrome/Edge use the Web Speech API and other browsers fall back to typed answers. |
| Voice typed fallback | No | Works in every browser; no microphone or key required. |
| Copy to clipboard | No | Uses the Clipboard API with an automatic "select and copy" fallback. |

If a key is present but the provider is unavailable, the API returns a clear retry error. The sample request still works because it never calls a provider. The browser speech fallback keeps voice usable if Gnani fails mid-session.

### Environment variables

Copy `.env.example` to `.env` in the repository root and edit as needed. The backend loads `.env` automatically.

```dotenv
# ---- Text: xAI Grok (optional) ----
GROK_API_KEY=            # or XAI_API_KEY / LLM_API_KEY
LLM_BASE_URL=https://api.x.ai/v1
LLM_MODEL=grok-4.7
LLM_TIMEOUT_SECONDS=24

# ---- Voice: Gnani AI (optional) ----
GNANI_API_KEY=
GNANI_BASE_URL=https://api.vachana.ai
GNANI_STT_MODEL=prisma-v3.0
GNANI_TTS_MODEL=timbre-v3.0
GNANI_TTS_VOICE=Shivani
GNANI_LANGUAGE=en-IN
GNANI_TIMEOUT_SECONDS=30

# Extra browser origins allowed to call the API in development.
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

The Grok key is only ever read on the server; it is never sent to the browser. `LLM_BASE_URL` and `LLM_MODEL` remain configurable because xAI evolves its model names. If Grok does not enable JSON response format, the client retries once without it and still extracts schema-only JSON.

Get keys from [console.x.ai](https://console.x.ai) and the [Gnani dashboard](https://app.gnani.ai/voice).

---

## What the app does

### Input
- Paste up to 3,000 characters, or load the sample request.
- Optional browser dictation (Chrome/Edge).
- `Ctrl` / `⌘` + `Enter` generates the brief.
- Clear validation for empty or over-long input.

### Brief
- **Project brief** overview, editable inline.
- **Scope clarity** counts that jump to each section and update live.
- **Confirmed Requirements** — clear statements with the client's exact words.
- **Unclear / To Be Confirmed** — mentioned, but subjective or ambiguous.
- **Missing Decisions** — decisions the project needs that were never mentioned.
- **Deliverables Checklist** — built from Confirmed requirements, checkable.
- **Questions for the Client** — one specific question per open item, editable and copyable.
- **Original request** — never altered, with verified quotes and vague wording highlighted.
- **Voice AI** — review open items one question at a time.

### Editing
- Click any item or question to edit inline.
- Add and delete items.
- Reclassify an item between Confirmed, Unclear, and Missing.
- Manually entered quotes are checked against the original request before saving.
- Copy the full brief as clean Markdown or copy just the client questions.
- Clipboard access is handled safely, with a manual fallback when the browser blocks it.

### Voice AI (P1)
- One question per turn. With `GNANI_API_KEY`, speech-to-text runs on **Gnani Prisma v3.0** and replies are spoken with **Gnani Timbre v3.0**. Without a key, the browser Web Speech API is used.
- Recorded audio is converted to 16 kHz mono WAV in the browser, sent to the backend, transcribed by Gnani, and never written to disk.
- Every proposed patch is shown for review. The brief changes only after **Apply changes**.
- **Undo** restores the previous brief after an applied voice change.
- Typed answers work everywhere, including browsers without speech recognition or when Gnani is unavailable.
- Sessions are limited to 10 minutes and 30 turns, with warnings as limits approach.
- No audio or transcript is stored by BriefReady.

### Theme and accessibility
- Light and dark Smart Bento themes, persisted in `localStorage`.
- Keyboard-operable controls and visible focus rings.
- Status is communicated with text and icons, not colour alone.
- Respects `prefers-reduced-motion`.
- Semantic headings, labelled form controls, and live regions for status messages.

---

## Architecture

```text
frontend/                 React 18 + Vite + TypeScript + Tailwind
  src/App.tsx             screen orchestration, editing, copy, voice, undo
  src/components/         Smart Bento UI and all interactive controls
  src/lib/brief.ts        CRUD, quote verification, Markdown export, highlights
  src/lib/audio.ts        browser recording → 16 kHz mono WAV for Gnani
  src/hooks/useSpeech.ts  Gnani STT/TTS with browser speech fallback
  src/index.css           light/dark design system

backend/
  app/main.py             FastAPI app, rate limits, headers, SPA serving
  app/llm.py              xAI Grok client with offline fallback
  app/voice_provider.py   Gnani Prisma STT and Timbre TTS client
  app/analysis.py         deterministic local analyser
  app/verification.py     quote sanitising and guarantees
  app/voice_logic.py      local voice turn and patch verification
  app/sample.py           hardcoded sample request and brief
  tests/                  pipeline, voice, provider, and API tests
```

### Quote guarantee

The backend owns verification. Every Confirmed and Unclear quote is case/whitespace-normalised and must occur in the original request. Invalid quotes are removed or the item is reclassified/tightened. The frontend repeats the same check while you type, so a bad quote cannot be saved through the UI either.

### API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check. |
| `GET` | `/api/voice/status` | Whether Gnani STT/TTS is configured. |
| `POST` | `/api/generate` | `{ "text": "..." }` → verified brief JSON. |
| `POST` | `/api/voice/turn` | One voice turn → reply, verified patches, next item. |
| `POST` | `/api/voice/stt` | Multipart audio → Gnani transcript. |
| `POST` | `/api/voice/tts` | `{ "text": "..." }` → Gnani MP3 audio. |
| `GET` | `/api/docs` | Interactive OpenAPI docs. |

Rate limits are in-memory per client: 8 brief generations per minute, 45 voice turns, 45 transcriptions, and 60 speech syntheses per minute. Input lengths are capped at 3,000 characters for requests, 500 for an utterance, and 5 MB for a recording.

### Security and privacy

- Secrets stay on the server; the browser never receives the Grok or Gnani key.
- Client text is treated as data inside delimited prompt blocks; the model is instructed to return schema-only JSON.
- Every model response is validated with Pydantic and re-verified locally before reaching the UI.
- Gnani audio is processed in memory and passed straight to the provider; BriefReady does not write it to disk.
- React rendering escapes user content. JSON responses are also escaped so they can never be treated as HTML (`<`, `>`, `&`).
- Security headers include CSP, `nosniff`, frame denial, strict referrer policy, and a microphone-only permissions policy.
- CORS is restricted to configured origins.
- No login, accounts, saved history, audio storage, or analytics. The brief lives in the tab; closing it discards the brief.

---

## Tests and checks

```bash
# Backend — 26 tests
npm test

# Frontend type check and production build
npm --prefix frontend run typecheck
npm run build
```

Test coverage includes the deterministic pipeline, quote verification, voice patch validation, Grok endpoint/auth behaviour, Gnani STT/TTS request shapes, API validation, rate-limit responses, and JSON/HTML safety.

---

## Browser support

- **Chrome / Edge**: full experience, including microphone recording and browser speech.
- **Firefox / Safari**: brief generation, editing, copying, Gnani voice when configured, and typed fallback. Browser speech recognition may be unavailable; the app says so instead of failing silently.

Microphone access requires a secure context: `localhost` works in development, and HTTPS is required when deployed. Gnani speech is optional; the typed fallback always remains available.

---

## Deployment notes

1. Build the frontend with `npm run build`.
2. Start FastAPI with `npm start` (it serves `frontend/dist`).
3. Put it behind HTTPS so microphone access is allowed.
4. Set environment variables in the host's secret manager — never commit `.env`.
5. If the app is served from a different origin than the API, add that origin to `ALLOWED_ORIGINS`.

The bundled deterministic analyser means the public demo remains usable even with no key configured or during a provider outage.
