import type { Brief } from "../types";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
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
      response.status === 429
        ? "Too many requests. Give it a moment and try again."
        : response.status === 502
          ? "The AI service is unavailable right now. Please try again."
          : "Something went wrong. Please try again.";
    throw new ApiError(payload?.detail || fallback, response.status);
  }

  return payload as T;
}

export async function generateBrief(text: string): Promise<Brief> {
  return requestJson<Brief>("/api/generate", { text });
}

export async function dictateAudio(blob: Blob): Promise<string> {
  const form = new FormData();
  const ext = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
  form.append("audio", blob, `dictation.${ext}`);

  let response: Response;
  try {
    response = await fetch("/api/dictate", { method: "POST", body: form });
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
