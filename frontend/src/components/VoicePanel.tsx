import { Mic, MicOff, ScrollText, ShieldCheck, Sparkles, Undo2 } from "lucide-react";
import type { Brief, VoiceStatus } from "../types";
import { VoiceOrb } from "./VoiceOrb";

interface VoicePanelProps {
  brief: Brief;
  status: VoiceStatus;
  canUndo: boolean;
  onOpen: () => void;
  onTranscript: () => void;
  onUndo: () => void;
}

const STATUS_LABEL: Record<VoiceStatus, string> = {
  ready: "Ready",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  paused: "Paused",
  ended: "Ended",
};

export function VoicePanel({
  brief,
  status,
  canUndo,
  onOpen,
  onTranscript,
  onUndo,
}: VoicePanelProps) {
  const openItems = brief.unclear.length + brief.missing.length;
  const active = status === "listening" || status === "speaking";

  const pillClass =
    status === "thinking"
      ? "clay-pill-amber text-amber"
      : status === "speaking"
        ? "bg-cobalt-50 text-cobalt-700"
        : "clay-pill-mint text-mint";

  return (
    <article
      className="glass-surface flex flex-col items-center gap-4 rounded-3xl p-5 text-center sm:p-6"
      aria-labelledby="voice-panel-heading"
    >
      <header className="flex w-full items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="voice-panel-heading" className="font-headline text-base font-bold text-ink">
            Voice AI
          </h2>
          <button
            type="button"
            onClick={onTranscript}
            className="rounded text-xs font-semibold text-cobalt transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
          >
            Got the answers? Talk to fill in
          </button>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${pillClass}`}
          aria-live="polite"
        >
          <span className="inline-flex h-3 items-center gap-0.5" aria-hidden="true">
            <span className={`voice-bar h-2 w-0.5 rounded-full bg-current ${active ? "" : "opacity-70"}`} />
            <span className={`voice-bar-2 h-3 w-0.5 rounded-full bg-current ${active ? "" : "opacity-70"}`} />
            <span className={`voice-bar-3 h-2 w-0.5 rounded-full bg-current ${active ? "" : "opacity-70"}`} />
          </span>
          {STATUS_LABEL[status]}
        </span>
      </header>

      <button
        type="button"
        onClick={onOpen}
        className="group my-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        aria-label="Open the Voice AI conversation"
      >
        <VoiceOrb status={status} size="lg" />
      </button>

      <p className="text-xs font-medium text-muted">
        {openItems > 0
          ? `Tap the orb to talk through ${openItems} open item${openItems === 1 ? "" : "s"}`
          : "The brief is fully defined — talk through any change"}
      </p>

      <div className="flex w-full items-center gap-2.5">
        <button
          type="button"
          onClick={onOpen}
          className="clay-cobalt inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        >
          {status === "listening" ? <MicOff size={14} /> : <Mic size={14} />}
          {status === "paused" ? "Resume session" : status === "ended" ? "Review session" : "Start session"}
        </button>
        <button
          type="button"
          onClick={onOpen}
          className="clay-pill-mint inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold text-mint transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint"
        >
          <Sparkles size={13} />
          Auto-fill
        </button>
      </div>

      {canUndo && (
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-cobalt transition hover:bg-cobalt-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        >
          <Undo2 size={11} />
          Undo last voice change
        </button>
      )}

      <div className="mt-auto flex w-full flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3 text-[9px] text-ink-faint">
        <span className="inline-flex items-center gap-1">
          <ScrollText size={10} />
          {openItems} open item{openItems === 1 ? "" : "s"}
        </span>
        <span className="inline-flex items-center gap-1">
          <ShieldCheck size={10} />
          No audio or transcript stored
        </span>
      </div>
    </article>
  );
}
