# Environment Variables

Copy `.env.example` to `.env` in the repository root. Never commit `.env` to version control.

## LLM (Text Brief & Voice Reasoning)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GROQ_API_KEY` / `LLM_API_KEY` | Optional | `""` | API key for the OpenAI-compatible LLM endpoint. Leave blank to use the local deterministic analyser. |
| `LLM_BASE_URL` | Optional | `https://api.groq.com/openai/v1` | OpenAI-compatible base URL (e.g., `https://generativelanguage.googleapis.com/v1beta/openai` for Gemini). |
| `LLM_MODEL` | Optional | `openai/gpt-oss-120b` | Model name (e.g., `gemini-flash-latest` for Gemini). |
| `LLM_TIMEOUT_SECONDS` | Optional | `24` | Request timeout in seconds. |

## Supabase (Authentication & Persistent History)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Optional | `""` | Supabase Project URL (`https://<ref>.supabase.co`). Leave blank to use local SQLite. |
| `SUPABASE_ANON_KEY` | Optional | `""` | Supabase `anon` public key (kept server-side in FastAPI). |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | `""` | Supabase `service_role` key, used only for verified account deletion (`/api/auth/delete-account`). |
| `BRIEFREADY_DB_PATH` | Optional | `data/briefready.db` | Custom SQLite file path when Supabase is not configured. |

## Gnani AI (Voice STT & TTS)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GNANI_API_KEY` | Optional | `""` | Gnani API key. Without it, Voice AI falls back to browser Web Speech + typed answers. |
| `GNANI_BASE_URL` | Optional | `https://api.vachana.ai` | Gnani API base URL. |
| `GNANI_STT_MODEL` | Optional | `prisma-v3.0` | Gnani speech-to-text model. |
| `GNANI_TTS_MODEL` | Optional | `timbre-v3.0` | Gnani text-to-speech model. |
| `GNANI_TTS_VOICE` | Optional | `Shivani` | Gnani voice name. |
| `GNANI_LANGUAGE` | Optional | `en-IN` | Default language code. |
| `GNANI_TIMEOUT_SECONDS` | Optional | `30` | Voice request timeout in seconds. |

## Server & CORS
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ALLOWED_ORIGINS` | Optional | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed browser origins for CORS. |
