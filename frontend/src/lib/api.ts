import type {
  Brief,
  ChatTurn,
  HistoryDetail,
  HistorySummary,
  User,
  VoiceTurnResponse,
} from "../types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let csrfToken: string | null = null;

function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  return headers;
}

async function requestJson<T>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "POST",
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "include",
      headers: authHeaders(body !== undefined ? { "Content-Type": "application/json" } : undefined),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("I couldn't reach the BriefReady service. Check your connection and try again.");
  }

  let payload: { detail?: string } | null = null;
  try {
    payload = (await response.json()) as { detail?: string };
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const fallback =
      response.status === 401
        ? "Please sign in to continue."
        : response.status === 429
          ? "Too many requests. Give it a moment and try again."
          : response.status === 502
            ? "The AI service is unavailable right now. Please try again."
            : "Something went wrong. Please try again.";
    throw new ApiError(payload?.detail || fallback, response.status);
  }

  return payload as T;
}

/**
 * Nudge the API awake. Free hosting tiers suspend the backend after a period
 * without traffic, so the first request of a session can take up to a minute.
 * Calling this as soon as the page opens hides most of that delay.
 */
export async function warmBackend(): Promise<boolean> {
  try {
    const response = await fetch("/api/health", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}

// ---- Auth & Account ----

interface SessionResponse {
  authenticated: boolean;
  user: User | null;
  csrf_token: string | null;
}

export async function getSession(): Promise<SessionResponse> {
  const data = await requestJson<SessionResponse>("/api/auth/me", "GET");
  setCsrfToken(data.csrf_token ?? null);
  return data;
}

export async function signup(
  name: string,
  email: string,
  password: string,
): Promise<{
  user: User;
  csrf_token: string | null;
  needs_email_verification?: boolean;
  detail?: string;
  dev_verify_token?: string;
}> {
  const data = await requestJson<{
    user: User;
    csrf_token: string | null;
    needs_email_verification?: boolean;
    detail?: string;
    dev_verify_token?: string;
  }>("/api/auth/signup", "POST", { name, email, password });
  setCsrfToken(data.csrf_token ?? null);
  return data;
}

export async function login(
  email: string,
  password: string,
): Promise<{ user: User; csrf_token: string }> {
  const data = await requestJson<{ user: User; csrf_token: string }>("/api/auth/login", "POST", {
    email,
    password,
  });
  setCsrfToken(data.csrf_token);
  return data;
}

export async function logout(): Promise<void> {
  try {
    await requestJson<{ ok: boolean }>("/api/auth/logout", "POST");
  } finally {
    setCsrfToken(null);
  }
}

export async function forgotPassword(
  email: string,
): Promise<{ detail: string; dev_reset_token?: string }> {
  return requestJson<{ detail: string; dev_reset_token?: string }>(
    "/api/auth/forgot-password",
    "POST",
    { email },
  );
}

export async function resetPassword(token: string, newPassword: string): Promise<{ detail: string }> {
  return requestJson<{ detail: string }>("/api/auth/reset-password", "POST", {
    token,
    new_password: newPassword,
  });
}

export async function verifyEmail(token: string): Promise<{ detail: string }> {
  return requestJson<{ detail: string }>("/api/auth/verify-email", "POST", { token });
}

export async function resendVerification(): Promise<{ detail: string; dev_verify_token?: string }> {
  return requestJson<{ detail: string; dev_verify_token?: string }>(
    "/api/auth/resend-verification",
    "POST",
  );
}

export async function updateProfile(name: string): Promise<{ user: User }> {
  return requestJson<{ user: User }>("/api/auth/profile", "PATCH", { name });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ detail: string; csrf_token: string }> {
  const data = await requestJson<{ detail: string; csrf_token: string }>(
    "/api/auth/change-password",
    "POST",
    { current_password: currentPassword, new_password: newPassword },
  );
  setCsrfToken(data.csrf_token);
  return data;
}

export async function deleteAccount(password: string): Promise<void> {
  await requestJson<{ ok: boolean }>("/api/auth/delete-account", "POST", { password });
  setCsrfToken(null);
}

export async function getGithubAuthUrl(): Promise<string> {
  const data = await requestJson<{ url: string }>("/api/auth/github/url", "GET");
  return data.url;
}

export async function exchangeOAuthTokens(
  accessToken: string,
  refreshToken = "",
): Promise<{ user: User; csrf_token: string }> {
  const data = await requestJson<{ user: User; csrf_token: string }>(
    "/api/auth/oauth/exchange",
    "POST",
    { access_token: accessToken, refresh_token: refreshToken },
  );
  setCsrfToken(data.csrf_token);
  return data;
}

// ---- History ----

export async function listHistory(params?: {
  q?: string;
  filter?: "all" | "missing" | "confirmed";
  sort?: "newest" | "oldest";
}): Promise<HistorySummary[]> {
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (params?.filter) search.set("filter", params.filter);
  if (params?.sort) search.set("sort", params.sort);
  const qs = search.toString();
  const data = await requestJson<{ items: HistorySummary[] }>(
    `/api/history${qs ? `?${qs}` : ""}`,
    "GET",
  );
  return data.items;
}

export async function getHistoryItem(id: string): Promise<HistoryDetail> {
  return requestJson<HistoryDetail>(`/api/history/${encodeURIComponent(id)}`, "GET");
}

export async function updateHistoryItem(
  id: string,
  payload: { brief: Brief; voice_history?: ChatTurn[]; title?: string },
): Promise<{ id: string; updated_at: string }> {
  return requestJson<{ id: string; updated_at: string }>(
    `/api/history/${encodeURIComponent(id)}`,
    "PATCH",
    payload,
  );
}

export async function deleteHistoryItem(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/history/${encodeURIComponent(id)}`, "DELETE");
}

// ---- Brief & Voice ----

export async function generateBrief(text: string): Promise<Brief & { history_id?: string }> {
  return requestJson<Brief & { history_id?: string }>("/api/generate", "POST", { text });
}

export async function dictateAudio(blob: Blob): Promise<string> {
  const form = new FormData();
  const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
  form.append("audio", blob, `dictation.${ext}`);

  let response: Response;
  try {
    response = await fetch("/api/dictate", {
      method: "POST",
      credentials: "include",
      headers: authHeaders(),
      body: form,
    });
  } catch {
    throw new ApiError("Could not reach the speech transcription service.");
  }

  let payload: { detail?: string; transcript?: string } | null = null;
  try {
    payload = (await response.json()) as { detail?: string; transcript?: string };
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new ApiError(payload?.detail || "Could not transcribe that recording.", response.status);
  }

  return (payload?.transcript ?? "").trim();
}

export async function sendVoiceTurn(
  brief: Brief,
  history: ChatTurn[],
  utterance: string,
): Promise<VoiceTurnResponse> {
  return requestJson<VoiceTurnResponse>("/api/voice/turn", "POST", {
    brief,
    history: history.slice(-10),
    utterance,
  });
}

export interface VoiceCapabilities {
  provider: string;
  configured: boolean;
  stt: boolean;
  tts: boolean;
  language?: string;
}

export async function getVoiceCapabilities(): Promise<VoiceCapabilities> {
  try {
    const response = await fetch("/api/voice/status", {
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("status");
    const data = (await response.json()) as Partial<VoiceCapabilities>;
    return {
      provider: typeof data.provider === "string" ? data.provider : "browser",
      configured: Boolean(data.configured),
      stt: Boolean(data.stt),
      tts: Boolean(data.tts),
      language: typeof data.language === "string" ? data.language : undefined,
    };
  } catch {
    return { provider: "browser", configured: false, stt: false, tts: false };
  }
}

async function errorDetail(response: Response, fallback: string): Promise<string> {
  try {
    const payload = (await response.json()) as { detail?: string };
    if (payload?.detail) return payload.detail;
  } catch {
    // Response was not JSON.
  }
  return fallback;
}

export async function transcribeAudio(blob: Blob, language?: string): Promise<string> {
  const form = new FormData();
  form.append("audio", blob, "answer.wav");
  if (language) form.append("language", language);

  let response: Response;
  try {
    response = await fetch("/api/voice/stt", {
      method: "POST",
      credentials: "include",
      headers: authHeaders(),
      body: form,
    });
  } catch {
    throw new ApiError("I couldn't reach the voice service. Type your answer instead.");
  }

  if (!response.ok) {
    const fallback =
      response.status === 503
        ? "Voice transcription is not configured. Type your answer instead."
        : response.status === 413
          ? "That recording was too long. Keep answers under 30 seconds."
          : "I couldn't transcribe that. Try again or type your answer.";
    throw new ApiError(await errorDetail(response, fallback), response.status);
  }

  const payload = (await response.json()) as { transcript?: string };
  return (payload.transcript ?? "").trim();
}

export async function synthesizeSpeech(text: string, language?: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch("/api/voice/tts", {
      method: "POST",
      credentials: "include",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ text, language }),
    });
  } catch {
    throw new ApiError("I couldn't reach the voice service.");
  }

  if (!response.ok) {
    throw new ApiError(
      await errorDetail(response, "The voice service is unavailable right now."),
      response.status,
    );
  }

  const type = response.headers.get("content-type") || "";
  if (!type.startsWith("audio/")) {
    throw new ApiError("The voice service returned an unexpected response.");
  }
  return response.blob();
}
