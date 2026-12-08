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

export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  action?: () => void;
}
