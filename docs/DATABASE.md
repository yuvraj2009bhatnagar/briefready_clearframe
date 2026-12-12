# Database & Authentication

## 1. Supabase PostgreSQL (Production)

Defined in [supabase/schema.sql](../supabase/schema.sql):

### `public.briefs`
| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key (`gen_random_uuid()`) |
| `user_id` | `uuid` | Foreign key → `auth.users(id)` `ON DELETE CASCADE` |
| `title` | `text` | Derived from overview or original text |
| `original_text` | `text` | Raw client request |
| `brief_json` | `jsonb` | Validated `Brief` payload |
| `voice_history_json` | `jsonb` | Voice conversation turns |
| `confirmed_count` | `integer` | Cached count for filtering |
| `unclear_count` | `integer` | Cached count for filtering |
| `missing_count` | `integer` | Cached count for filtering |
| `created_at` | `timestamptz` | Creation timestamp |
| `updated_at` | `timestamptz` | Last update timestamp |

### Row Level Security (RLS)
RLS is enabled on `public.briefs` with policies for `SELECT`, `INSERT`, `UPDATE`, and `DELETE` enforcing `auth.uid() = user_id`. Backend requests pass the user's Supabase JWT so Postgres enforces isolation independently of application code.

---

## 2. SQLite Fallback (Local / Tests)

When `SUPABASE_URL` is unset, `backend/app/db.py` initializes `data/briefready.db` (or `BRIEFREADY_DB_PATH`) with `WAL` mode and `PRAGMA foreign_keys = ON`:

- **`users`**: `id`, `email` (unique), `name`, `password_hash` (`scrypt`), `email_verified`, `created_at`, `updated_at`.
- **`sessions`**: `id`, `user_id` (FK → `users.id` cascade), `token_hash` (SHA-256), `csrf_token`, `expires_at`, `revoked`, `created_at`.
- **`auth_tokens`**: `id`, `user_id` (FK → `users.id` cascade), `kind` (`verify_email` | `reset_password`), `token_hash` (SHA-256), `expires_at`, `used`, `created_at`.
- **`briefs`**: Same logical columns as `public.briefs` (JSON stored as `TEXT`), queried with `WHERE id = ? AND user_id = ?`.
