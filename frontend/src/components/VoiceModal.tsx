import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AudioLines,
  Check,
  CircleStop,
  Clock3,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  Brief,
  ChatTurn,
  VoicePatch,
  VoiceStatus,
} from "../types";
import { sendVoiceTurn } from "../lib/api";
import { fallbackQuestion } from "../lib/brief";
import {
  useSpeechRecognition,
  useSpeechSynthesis,
  useVoiceCapabilities,
} from "../hooks/useSpeech";
import { VoiceOrb } from "./VoiceOrb";

const MAX_SECONDS = 10 * 60;
const MAX_TURNS = 30;
const WARN_SECONDS = 8 * 60;
const WARN_TURNS = 24;

interface VoiceModalProps {
  open: boolean;
  brief: Brief;
  canUndo: boolean;
  onClose: () => void;
  onApplyPatches: (patches: VoicePatch[]) => void;
  onUndo: () => void;
  onEndSession: () => void;
  onStatusChange: (status: VoiceStatus) => void;
  onNotice: (message: string, actionLabel?: string, action?: () => void) => void;
}

interface Message {
  role: "assistant" | "user";
  content: string;
}

function nextQuestion(brief: Brief): { text: string; id: string } | null {
  const item = [...brief.unclear, ...brief.missing].find(
    (candidate) => !candidate.text.toLowerCase().includes("deferred"),
  );
  if (!item) return null;
  const isUnclear = brief.unclear.some((candidate) => candidate.id === item.id);
  return { text: fallbackQuestion(item.text, isUnclear ? "unclear" : "missing"), id: item.id };
}

function patchLabel(patch: VoicePatch): string {
  switch (patch.op) {
    case "resolve":
      return "Move to Confirmed";
    case "refine":
      return "Keep Unclear · refine";
    case "defer":
      return "Keep Missing · deferred";
    case "add":
      return "Add new item";
  }
}

export function VoiceModal({
  open,
  brief,
  canUndo,
  onClose,
  onApplyPatches,
  onUndo,
  onEndSession,
  onStatusChange,
  onNotice,
}: VoiceModalProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<VoiceStatus>("ready");
  const [pending, setPending] = useState<VoicePatch[]>([]);
  const [applied, setApplied] = useState<VoicePatch[]>([]);
  const [autoApply, setAutoApply] = useState(true);
  const [typed, setTyped] = useState("");
  const [sending, setSending] = useState(false);
  const [muted, setMuted] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [turns, setTurns] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const voice = useVoiceCapabilities();

  const initialized = useRef(false);
  const ended = useRef(false);
  const openRef = useRef(open);
  const micEnabledRef = useRef(micEnabled);
  const mutedRef = useRef(muted);
  const turnsRef = useRef(turns);
  const elapsedRef = useRef(elapsed);
  const startedAt = useRef<number | null>(null);
  const warningSent = useRef(false);
  const closeButton = useRef<HTMLButtonElement | null>(null);
  const transcriptEnd = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<Message[]>([]);
  const briefRef = useRef(brief);
  const autoApplyRef = useRef(autoApply);
  const finishRef = useRef<(reason?: string) => void>(() => undefined);

  openRef.current = open;
  micEnabledRef.current = micEnabled;
  mutedRef.current = muted;
  turnsRef.current = turns;
  elapsedRef.current = elapsed;
  messagesRef.current = messages;
  briefRef.current = brief;
  autoApplyRef.current = autoApply;

  useEffect(() => {
    onStatusChange(status);
  }, [status, onStatusChange]);

  const finishSession = useCallback(
    (reason?: string) => {
      if (ended.current) return;
      ended.current = true;
      recognition.stop();
      speech.cancel();
      setStatus("ended");
      const openItems = brief.unclear.length + brief.missing.length;
      const summary = reason
        ? `${reason} ${resolvedCount} item${resolvedCount === 1 ? "" : "s"} moved forward this session; ${openItems} still open in the brief.`
        : `We can stop there. ${resolvedCount} item${resolvedCount === 1 ? "" : "s"} moved forward this session; ${openItems} still open in the brief.`;
      setMessages((current) => [...current, { role: "assistant", content: summary }]);
      onEndSession();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brief.missing.length, brief.unclear.length, onEndSession, resolvedCount],
  );
  finishRef.current = finishSession;

  const micEnabledRefStable = useRef(micEnabled);
  micEnabledRefStable.current = micEnabled;

  const handleTranscript = useCallback(
    (text: string) => {
      if (!openRef.current || ended.current) return;
      if (sending) return;
      const utterance = text.trim();
      if (!utterance) return;
      if (turnsRef.current >= MAX_TURNS) {
        finishRef.current("We reached the 30-turn limit.");
        return;
      }
      if (elapsedRef.current >= MAX_SECONDS) {
        finishRef.current("We reached the 10-minute session limit.");
        return;
      }

      const userMessage: Message = { role: "user", content: utterance };
      const history: Message[] = [...messagesRef.current, userMessage];
      setMessages(history);
      setTurns((value) => value + 1);
      setTyped("");
      setSending(true);
      setStatus("thinking");
      setNotice(null);

      const historyForApi: ChatTurn[] = history
        .filter((message) => message.content.trim())
        .slice(-10)
        .map((message) => ({ role: message.role, content: message.content }));

      void sendVoiceTurn(briefRef.current, historyForApi, utterance)
        .then((response) => {
          const assistant: Message = { role: "assistant", content: response.reply };
          setMessages((current) => [...current, assistant]);
          if (response.patches.length > 0) {
            if (autoApplyRef.current) {
              onApplyPatches(response.patches);
              const count = response.patches.filter(
                (patch) => patch.op === "resolve" || patch.op === "add",
              ).length;
              setResolvedCount((value) => value + count);
              setApplied((current) => [...response.patches, ...current]);
            } else {
              setPending((current) => {
                const existing = new Set(current.map((patch) => patch.item_id));
                return [...current, ...response.patches.filter((patch) => !existing.has(patch.item_id))];
              });
            }
          }
          setSending(false);

          if (!openRef.current) {
            setStatus("paused");
            return;
          }

          setStatus("speaking");
          speech.speak(response.reply, () => {
            if (ended.current || !openRef.current) {
              setStatus((current) => (current === "ended" ? current : "paused"));
              return;
            }
            if (response.done) {
              finishRef.current("That covers the main gaps.");
              return;
            }
            if (micEnabledRefStable.current) {
              setStatus("listening");
              recognition.start();
            } else {
              setStatus("paused");
            }
          });
        })
        .catch((error: Error) => {
          setSending(false);
          setStatus("paused");
          setNotice(error.message || "The voice service did not respond. You can type your answer.");
        });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brief, sending],
  );

  const recognition = useSpeechRecognition({
    onFinal: handleTranscript,
    gnani: voice.stt,
  });
  const speech = useSpeechSynthesis({ muted, gnani: voice.tts });

  const startListening = useCallback(() => {
    if (!openRef.current || ended.current) return;
    if (!recognition.supported) {
      setNotice("Speech recognition is not supported in this browser. Type your answer instead.");
      setStatus("paused");
      return;
    }
    if (!micEnabledRef.current) {
      setStatus("paused");
      return;
    }
    setStatus("listening");
    const started = recognition.start();
    if (!started) setStatus("paused");
  }, [recognition]);

  useEffect(() => {
    if (!recognition.permissionDenied) return;
    setMicEnabled(false);
    setStatus("paused");
    setNotice("Microphone access is blocked. The session continues in typed mode — nothing is lost.");
  }, [recognition.permissionDenied]);

  useEffect(() => {
    if (voice.loading) return;
    if (recognition.supported) {
      setMicEnabled(true);
      return;
    }
    setMicEnabled(false);
  }, [recognition.supported, voice.loading]);

  useEffect(() => {
    if (recognition.error) {
      setNotice(recognition.error);
      if (status === "listening") setStatus("paused");
    }
  }, [recognition.error, status]);

  useEffect(() => {
    if (!open) return;
    if (initialized.current) {
      if (status === "ended" || status === "thinking" || sending) return;
      window.setTimeout(() => {
        if (micEnabledRef.current && recognition.supported) startListening();
        else setStatus("paused");
      }, 120);
      return;
    }
    initialized.current = true;
    startedAt.current = Date.now();
    const question = nextQuestion(brief);
    const greeting = question
      ? `Hi. Let's close the biggest gaps first. ${question.text}`
      : "Hi. Every important item is already resolved or deferred. You can review the brief, or tell me what changed.";
    setMessages([{ role: "assistant", content: greeting }]);
    setStatus("speaking");
    speech.speak(greeting, () => {
      if (!openRef.current) {
        setStatus("paused");
        return;
      }
      if (question && micEnabledRef.current) startListening();
      else setStatus("paused");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) {
      if (initialized.current && !ended.current) {
        recognition.stop();
        speech.cancel();
        setStatus("paused");
      }
      return;
    }
    window.setTimeout(() => closeButton.current?.focus(), 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", handler);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!initialized.current || !open) return;
    const timer = window.setInterval(() => {
      if (ended.current) return;
      const seconds = startedAt.current ? Math.floor((Date.now() - startedAt.current) / 1000) : 0;
      setElapsed(seconds);
      if (seconds >= MAX_SECONDS) {
        finishRef.current("We reached the 10-minute session limit.");
      } else if (seconds >= WARN_SECONDS && !warningSent.current) {
        warningSent.current = true;
        setNotice("About two minutes left in this voice session. You can wrap up whenever you like.");
        onNotice("About two minutes left in the voice session.");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, onNotice]);

  useEffect(() => {
    if (turns >= WARN_TURNS && turns < MAX_TURNS && !warningSent.current) {
      warningSent.current = true;
      setNotice("You have used most of the 30 turns. End whenever you are ready.");
    }
  }, [turns]);

  useEffect(() => {
    if (open) transcriptEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, open, pending, sending]);

  if (!open) return null;

  const submitTyped = () => {
    if (!typed.trim() || sending) return;
    recognition.stop();
    handleTranscript(typed);
  };

  const apply = () => {
    if (!pending.length) return;
    const count = pending.filter((patch) => patch.op === "resolve" || patch.op === "add").length;
    onApplyPatches(pending);
    setResolvedCount((value) => value + count);
    setApplied((current) => [...pending, ...current]);
    setPending([]);
    onNotice(
      `${pending.length} change${pending.length === 1 ? "" : "s"} applied to the brief.`,
      "Undo",
      onUndo,
    );
  };

  const pause = () => {
    recognition.stop();
    speech.cancel();
    setStatus("paused");
  };

  const resume = () => {
    if (ended.current) return;
    if (micEnabled && recognition.supported) startListening();
    else setStatus("paused");
  };

  const handleOrbTap = () => {
    if (ended.current || sending) return;
    if (status === "listening") {
      recognition.finishSpeaking();
      setStatus("thinking");
      return;
    }
    if (status === "speaking") {
      speech.cancel();
      if (micEnabled && recognition.supported) startListening();
      else setStatus("paused");
      return;
    }
    resume();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (next) {
      speech.cancel();
      if (!ended.current) {
        setStatus("paused");
        recognition.stop();
      }
    }
  };

  const sessionMinutes = Math.floor(elapsed / 60);
  const sessionSeconds = elapsed % 60;
  const warning = elapsed >= WARN_SECONDS || turns >= WARN_TURNS;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-5">
      <div
        className="glass-surface relative flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:h-[min(780px,88vh)] sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-modal-title"
      >
        <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="clay-cobalt grid h-9 w-9 shrink-0 place-items-center rounded-2xl text-white">
              <AudioLines size={17} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="voice-modal-title"
                className="font-headline text-base font-bold leading-tight tracking-tight text-ink sm:text-lg"
              >
                Voice AI Conversation
              </h2>
              <p className="mt-0.5 text-[11px] text-muted">
                {voice.stt || voice.tts ? "Gnani AI voice · " : ""}
                One question at a time · talk naturally to fill your brief
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="neu-well mr-1 hidden items-center gap-1 rounded-full px-2 py-1 text-[10px] tabular-nums text-ink-faint sm:flex">
              <Clock3 size={10} />
              {String(sessionMinutes).padStart(2, "0")}:{String(sessionSeconds).padStart(2, "0")} / 10:00
            </span>
            <span className="neu-well mr-1 rounded-full px-2 py-1 text-[10px] tabular-nums text-ink-faint">
              {turns}/{MAX_TURNS}
            </span>
            <span className="neu-well mr-1 hidden items-center gap-1 rounded-full px-2 py-1 text-[10px] text-ink-faint sm:flex">
              <AudioLines size={10} />
              {voice.stt || voice.tts ? "Gnani" : "Browser"}
            </span>
            {canUndo && (
              <button
                type="button"
                onClick={() => {
                  onUndo();
                  onNotice("Last change undone.");
                }}
                className="icon-button"
                aria-label="Undo last change"
                title="Undo last change"
              >
                <Undo2 size={15} />
              </button>
            )}
            <button
              type="button"
              ref={closeButton}
              onClick={onClose}
              className="icon-button"
              aria-label="Close voice session"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_310px]">
          <div className="flex min-h-0 flex-col">
            <div className="flex items-center gap-3 border-b border-ink/5 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={handleOrbTap}
                disabled={ended.current || sending}
                className="rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:opacity-60"
                aria-label={
                  status === "listening"
                    ? "Finish speaking and send"
                    : status === "speaking"
                      ? "Interrupt AI and speak"
                      : "Tap to speak"
                }
                title={
                  status === "listening"
                    ? "Tap to send now"
                    : status === "speaking"
                      ? "Tap to interrupt and speak"
                      : "Tap to speak"
                }
              >
                <VoiceOrb status={status} size="sm" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-faint">
                  {status === "listening"
                    ? "Listening to you · tap orb to send"
                    : status === "thinking"
                      ? "Finding the next question"
                      : status === "speaking"
                        ? "Speaking · tap orb to interrupt"
                        : status === "ended"
                          ? "Session complete"
                          : "Paused · tap orb to speak"}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">
                  {micEnabled
                    ? autoApply
                      ? "Talk naturally — details you share fill the brief automatically."
                      : "One question at a time. Your words fill the brief; nothing is assumed."
                    : "Typed mode is on. Every answer is quoted exactly as you type it."}
                </p>
              </div>
            </div>

            {notice && (
              <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-800 sm:mx-6">
                <AlertCircle size={13} className="mt-px shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6" aria-live="polite">
              <div className="space-y-3">
                {messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:text-[13px] ${
                        message.role === "user"
                          ? "rounded-br-md bg-cobalt-600 text-white shadow-cobalt"
                          : "neu-well rounded-bl-md text-ink"
                      }`}
                    >
                      {message.role === "assistant" && (
                        <span className="mb-1 flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-cobalt-600">
                          <Sparkles size={9} />
                          BriefReady
                        </span>
                      )}
                      {message.content}
                    </div>
                  </div>
                ))}

                {recognition.interim && (
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-md border border-cobalt/20 bg-cobalt-50 px-3.5 py-2.5 text-xs italic text-cobalt-700">
                      {recognition.interim}
                    </div>
                  </div>
                )}

                {sending && (
                  <div className="flex items-center gap-2 pl-1 text-[10px] text-ink-faint">
                    <span className="flex gap-1">
                      {[0, 1, 2].map((dot) => (
                        <span
                          key={dot}
                          className="h-1.5 w-1.5 animate-bounce rounded-full bg-cobalt/60"
                          style={{ animationDelay: `${dot * 0.12}s` }}
                        />
                      ))}
                    </span>
                    Checking your words against the brief…
                  </div>
                )}

                <div ref={transcriptEnd} />
              </div>
            </div>

            <div className="lg:hidden">
              {pending.length > 0 && (
                <div className="max-h-48 overflow-y-auto border-t border-tangerine/15 bg-tangerine-50/40 px-4 py-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-tangerine-700">
                      Review {pending.length} proposed change{pending.length === 1 ? "" : "s"}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPending([])}
                      className="text-[10px] font-semibold text-ink-faint hover:text-ink"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="space-y-2">
                    {pending.map((patch) => (
                      <div key={`${patch.item_id}-${patch.op}-mobile`} className="neu-well rounded-xl p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-cobalt-700">
                            {patchLabel(patch)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-cobalt-50 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-cobalt-700">
                            <Mic size={8} />
                            Voice
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] font-semibold leading-snug text-ink">{patch.text}</p>
                        <p className="mt-1 rounded-md bg-cobalt-50/70 px-2 py-1 text-[10px] italic leading-relaxed text-cobalt-700">
                          “{patch.quote}”
                        </p>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={apply} className="cobalt-button mt-2 w-full justify-center !py-2">
                    <Check size={13} />
                    Apply changes
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-ink/10 bg-white/20 px-4 py-3 dark:bg-white/[0.03] sm:px-6">
              {status === "ended" ? (
                <div className="neu-well rounded-xl px-3 py-3 text-center">
                  <p className="text-xs font-semibold text-ink">This session has ended.</p>
                  <p className="mt-0.5 text-[10px] text-ink-faint">
                    Your brief is still fully editable and copyable.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <label htmlFor="voice-typed" className="sr-only">
                      Type an answer
                    </label>
                    <input
                      id="voice-typed"
                      value={typed}
                      onChange={(event) => setTyped(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          submitTyped();
                        }
                      }}
                      placeholder={micEnabled ? "Or type your answer…" : "Type your answer…"}
                      maxLength={500}
                      className="input-well min-w-0 flex-1 px-3 py-2.5 text-xs text-ink"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={submitTyped}
                      disabled={!typed.trim() || sending}
                      className="cobalt-button !px-3 !py-2.5 disabled:opacity-40"
                      aria-label="Send typed answer"
                    >
                      <Send size={15} />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {status === "listening" && (
                      <button
                        type="button"
                        onClick={() => {
                          recognition.finishSpeaking();
                          setStatus("thinking");
                        }}
                        className="voice-control !bg-cobalt-600 !text-white"
                      >
                        <Check size={12} />
                        Done speaking
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (status === "paused") resume();
                        else pause();
                      }}
                      className="voice-control"
                      aria-label={status === "paused" ? "Resume listening" : "Pause listening"}
                    >
                      {status === "paused" ? <Play size={12} /> : <Pause size={12} />}
                      {status === "paused" ? "Resume" : "Pause"}
                    </button>
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="voice-control"
                      aria-label={muted ? "Unmute AI voice" : "Mute AI voice"}
                    >
                      {muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                      {muted ? "Unmute" : "Mute"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTranscript("I want to skip this question.")}
                      className="voice-control"
                      disabled={sending}
                    >
                      <SkipForward size={12} />
                      Skip
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTranscript("I don't know — let's decide that later.")}
                      className="voice-control"
                      disabled={sending}
                    >
                      I don&apos;t know
                    </button>
                    <button
                      type="button"
                      onClick={() => finishSession()}
                      className="voice-control !text-crimson-600 hover:!bg-crimson-50"
                    >
                      <CircleStop size={12} />
                      End session
                    </button>
                    <span className="ml-auto hidden items-center gap-1 text-[9px] text-ink-faint sm:flex">
                      <ShieldCheck size={10} />
                      {voice.stt ? "Gnani processes audio · not stored" : "No audio or transcript stored"}
                    </span>
                  </div>
                </>
              )}
              {warning && status !== "ended" && (
                <p className="mt-2 text-[10px] text-amber-700">
                  Session limits: 10 minutes and 30 turns. The AI will wrap up gracefully.
                </p>
              )}
            </div>
          </div>

          <aside className="hidden min-h-0 flex-col border-l border-ink/10 bg-white/20 lg:flex dark:bg-white/[0.03]">
            <div className="flex items-center justify-between border-b border-ink/5 px-4 py-3">
              <div>
                <p className="eyebrow">{autoApply ? "Live brief updates" : "Review and apply"}</p>
                <p className="mt-0.5 text-[10px] text-ink-faint">
                  {autoApply
                    ? "Details picked from the conversation fill your brief live."
                    : "Changes touch the brief only after you confirm."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoApply((v) => !v)}
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold transition ${
                  autoApply ? "bg-mint-50 text-mint-700" : "bg-ink/10 text-ink-faint"
                }`}
                title="Toggle automatic brief updates during conversation"
              >
                {autoApply ? "Auto-fill ON" : "Manual"}
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {pending.length ? (
                <div className="space-y-2">
                  {pending.map((patch) => (
                    <div key={`${patch.item_id}-${patch.op}`} className="neu-well rounded-xl p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-cobalt-700">
                          {patchLabel(patch)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-cobalt-50 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-cobalt-700">
                          <Mic size={8} />
                          Voice
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] font-semibold leading-snug text-ink">{patch.text}</p>
                      <p className="mt-1.5 rounded-lg bg-cobalt-50/70 px-2 py-1.5 text-[10px] italic leading-relaxed text-cobalt-700">
                        “{patch.quote}”
                      </p>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={apply}
                    className="cobalt-button w-full justify-center !py-2.5"
                  >
                    <Check size={14} />
                    Apply changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setPending([])}
                    className="w-full rounded-lg px-2 py-1.5 text-[10px] font-semibold text-ink-faint transition hover:bg-white/40 hover:text-ink dark:hover:bg-white/10"
                  >
                    Dismiss suggestions
                  </button>
                </div>
              ) : applied.length ? (
                <div className="space-y-2">
                  {applied.map((patch, idx) => (
                    <div key={`${patch.item_id}-${patch.op}-${idx}`} className="neu-well rounded-xl p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-mint-700">
                          {patchLabel(patch)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-mint-50 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-mint-700">
                          <Check size={8} />
                          Applied
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] font-semibold leading-snug text-ink">{patch.text}</p>
                      <p className="mt-1.5 rounded-lg bg-cobalt-50/70 px-2 py-1.5 text-[10px] italic leading-relaxed text-cobalt-700">
                        “{patch.quote}”
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-ink/15 bg-white/10 px-3 py-6 text-center">
                  <span className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-mint-50 text-mint-700">
                    <Check size={15} />
                  </span>
                  <p className="mt-2 text-[11px] font-semibold text-ink">Ready to fill your brief</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-faint">
                    Speak naturally — any clear details you share will appear here with your exact quote.
                  </p>
                </div>
              )}

              <div className="neu-well mt-4 rounded-xl p-3">
                <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-ink-faint">
                  <MicOff size={10} />
                  What voice never does
                </p>
                <ul className="mt-2 space-y-1.5 text-[10px] leading-relaxed text-ink-faint">
                  <li>It never writes a value the speaker did not say.</li>
                  <li>It never marks a vague answer as Confirmed.</li>
                  <li>You can undo any voice change in one click.</li>
                </ul>
                <p className="mt-2 border-t border-ink/5 pt-2 text-[9px] leading-relaxed text-ink-faint">
                  {voice.stt || voice.tts
                    ? "Speech: Gnani Prisma / Timbre. Audio is processed transiently and never stored."
                    : "Browser speech is used when Gnani voice is not configured."}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
