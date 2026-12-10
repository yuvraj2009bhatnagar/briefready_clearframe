export type SectionKey = "confirmed" | "unclear" | "missing";

export interface BriefItem {
  id: string;
  text: string;
  quote: string;
}

export interface Deliverable {
  id: string;
  text: string;
  done: boolean;
}

export interface Question {
  id: string;
  text: string;
  about: string;
}

export interface Brief {
  overview: string;
  confirmed: BriefItem[];
  unclear: BriefItem[];
  missing: BriefItem[];
  deliverables: Deliverable[];
  questions: Question[];
}

export type VoiceOp = "resolve" | "refine" | "defer" | "add";

export interface VoicePatch {
  op: VoiceOp;
  item_id: string;
  text: string;
  quote: string;
}

export interface VoiceTurnResponse {
  reply: string;
  patches: VoicePatch[];
  next_item_id: string | null;
  done: boolean;
}

export interface ChatTurn {
  role: "assistant" | "user";
  content: string;
}

export type VoiceStatus = "ready" | "listening" | "thinking" | "speaking" | "paused" | "ended";

export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  action?: () => void;
}

export interface User {
  id: string;
  email: string;
  name: string;
  email_verified: boolean;
  created_at: string;
}

export interface HistorySummary {
  id: string;
  title: string;
  original_text: string;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  created_at: string;
  updated_at: string;
}

export interface HistoryDetail extends HistorySummary {
  brief: Brief;
  voice_history: ChatTurn[];
}
