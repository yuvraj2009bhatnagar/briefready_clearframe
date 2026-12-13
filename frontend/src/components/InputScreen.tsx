import { useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  CircleX,
  FileText,
  Mic,
  MicOff,
  WandSparkles,
} from "lucide-react";
import { useSpeechRecognition } from "../hooks/useSpeech";
import { useGsapReveal } from "../hooks/useGsapReveal";
import { DEMO_EMAIL, DEMO_PASSWORD } from "../lib/demo";

const MAX_CHARS = 3000;

interface InputScreenProps {
  value: string;
  onChange: (value: string) => void;
  onGenerate: () => void;
  onLoadSample: () => void;
  error: string | null;
  showDemo?: boolean;
  onSignIn?: () => void;
}

export function InputScreen({
  value,
  onChange,
  onGenerate,
  onLoadSample,
  error,
  showDemo = false,
  onSignIn,
}: InputScreenProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [dictationNotice, setDictationNotice] = useState<string | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);

  useGsapReveal(rootRef, []);

  const dictation = useSpeechRecognition({
    continuous: true,
    onFinal: (transcript) => {
      const prefix = value.trim() ? `${value.trim()} ` : "";
      onChange(`${prefix}${transcript}`);
      setLocalError(null);
    },
  });

  const tooLong = value.length > MAX_CHARS;
  const empty = !value.trim();
  const displayError = error || localError;

  const handleGenerate = () => {
    if (empty) {
      setLocalError("Paste a client request first, or load the sample.");
      return;
    }
    if (tooLong) {
      setLocalError(`This is ${value.length - MAX_CHARS} characters over the limit. Trim it to 3,000 or fewer.`);
      return;
    }
    setLocalError(null);
    onGenerate();
  };

  const handleDictation = () => {
    if (!dictation.supported) {
      setDictationNotice("Voice dictation needs Chrome or Edge. Typing works everywhere.");
      return;
    }
    setDictationNotice(null);
    if (dictation.listening) dictation.stop();
    else dictation.start();
  };

  const inputError = displayError || dictation.error;

  return (
    <main ref={rootRef} className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 pb-14 pt-10 sm:px-8 sm:pt-14">
      <section className="mx-auto max-w-3xl text-center">
        <h1
          data-gsap="hero"
          className="font-headline text-[2.5rem] font-extrabold leading-[1.06] tracking-[-0.04em] sm:text-6xl lg:text-[4.25rem]"
        >
          <span className="clay-text block">A vague request.</span>
          <span className="clay-text-accent mt-1 block">A brief you can trust.</span>
        </h1>
        <p data-gsap="hero" className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-lg">
          Paste one client message. BriefReady separates what they stated clearly, what is
          still vague, and what nobody has decided yet — with every quote checked against
          their exact words.
        </p>
      </section>

      {showDemo && onSignIn && (
        <div
          data-gsap="card"
          className="clay-pill-cobalt mx-auto flex w-full max-w-3xl flex-col items-center justify-between gap-3 rounded-2xl px-4 py-3 text-center sm:flex-row sm:text-left"
        >
          <p className="text-xs leading-relaxed text-ink-soft">
            <span className="font-bold text-cobalt-700">Just exploring? Use the demo account:</span>{" "}
            <span className="font-mono text-[11px]">{DEMO_EMAIL}</span>
            <span className="mx-1 text-ink-faint">/</span>
            <span className="font-mono text-[11px]">{DEMO_PASSWORD}</span>
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="clay-cobalt shrink-0 rounded-full px-4 py-2 text-xs font-bold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
          >
            Sign in to try it
          </button>
        </div>
      )}

      <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div data-gsap="card" className="glass-surface overflow-hidden rounded-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-5 py-4 sm:px-6">
            <h2 className="font-headline text-base font-bold tracking-tight text-ink">
              Paste the client&apos;s message
            </h2>
          </div>

          <div className="p-4 sm:p-6">
            <div className="relative">
              <label htmlFor="client-request" className="sr-only">
                Client request
              </label>
              <textarea
                id="client-request"
                value={value}
                onChange={(event) => {
                  onChange(event.target.value);
                  setLocalError(null);
                }}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    handleGenerate();
                  }
                }}
                rows={8}
                spellCheck
                placeholder="e.g. Build a modern website for my bakery. Keep it simple and finish quickly. We might want online ordering too."
                className="neu-well min-h-[200px] w-full resize-y rounded-2xl px-4 py-4 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink-faint/70 focus:ring-2 focus:ring-cobalt sm:px-5 sm:text-base"
                aria-describedby="request-help request-error"
                aria-invalid={Boolean(inputError || tooLong)}
              />
              {(dictation.listening || dictation.transcribing) && (
                <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-xl border border-cobalt/20 bg-cobalt-50/95 px-3 py-2 text-xs text-cobalt-700 shadow-soft backdrop-blur">
                  <span className="flex items-end gap-0.5" aria-hidden="true">
                    {[0, 1, 2, 3].map((bar) => (
                      <span
                        key={bar}
                        className="h-3 w-0.5 origin-bottom animate-pulse rounded-full bg-cobalt"
                        style={{ animationDelay: `${bar * 0.12}s` }}
                      />
                    ))}
                  </span>
                  <span className="font-medium">
                    {dictation.transcribing
                      ? "Transcribing your recording…"
                      : dictation.interim || "Listening… speak the request"}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDictation}
                  disabled={dictation.transcribing}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:opacity-50 ${
                    dictation.listening
                      ? "bg-crimson-50 text-crimson-700"
                      : "text-ink-soft hover:bg-white/40 hover:text-ink dark:hover:bg-white/10"
                  }`}
                  aria-label={dictation.listening ? "Stop dictating" : "Dictate the request"}
                >
                  {dictation.supported ? <Mic size={14} /> : <MicOff size={14} />}
                  {dictation.transcribing
                    ? "Transcribing…"
                    : dictation.listening
                      ? "Stop dictation"
                      : "Dictate"}
                </button>
              </div>
              <span
                className={`text-xs tabular-nums ${
                  tooLong ? "font-semibold text-crimson" : "text-muted"
                }`}
                aria-live="polite"
              >
                {value.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
              </span>
            </div>

            {(inputError || dictationNotice) && (
              <div
                id="request-error"
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-crimson/20 bg-crimson-50 px-3.5 py-2.5 text-xs leading-relaxed text-crimson-700"
              >
                <CircleX size={15} className="mt-px shrink-0" aria-hidden="true" />
                <span>{inputError || dictationNotice}</span>
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => {
                  onLoadSample();
                  setLocalError(null);
                }}
                className="ghost-button justify-center !rounded-full"
              >
                <FileText size={15} />
                Load sample request
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={empty || tooLong}
                className="clay-primary inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-px disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none"
              >
                <WandSparkles size={16} aria-hidden="true" />
                Generate brief
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
            <p id="request-help" className="mt-3 text-[10px] leading-relaxed text-ink-faint sm:text-left">
              Press Ctrl / ⌘ + Enter to generate.
            </p>
          </div>
        </div>

        <aside id="how-it-works" className="flex flex-col gap-6 lg:sticky lg:top-24">
          <div data-gsap="card" className="clay-tile rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-sm font-bold text-ink">Inside every brief</h2>
              <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-ink-faint">
                3 labels
              </span>
            </div>
            <div className="mt-4 flex flex-col gap-3">
              <LegendRow
                icon={<CheckCircle2 size={14} />}
                title="Confirmed"
                text="Clear and specific, with the client's exact words."
                tone="mint"
              />
              <LegendRow
                icon={<CircleHelp size={14} />}
                title="Unclear"
                text="Mentioned, but subjective or ambiguous."
                tone="amber"
              />
              <LegendRow
                icon={<CircleX size={14} />}
                title="Missing"
                text="A decision this project needs that they never mentioned."
                tone="crimson"
              />
            </div>
          </div>

          <div data-gsap="card" className="clay-tile relative overflow-hidden rounded-3xl p-5">
            <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-cobalt/20 blur-2xl" />
            <div className="relative">
              <span className="eyebrow">The trust rule</span>
              <p className="mt-2 font-headline text-lg font-bold leading-snug tracking-tight text-ink">
                If it isn&apos;t in their words, it isn&apos;t in Confirmed.
              </p>
              <div className="neu-well mt-4 rounded-2xl p-3 text-xs leading-relaxed text-ink-soft">
                <span className="quote-mark font-medium">Keep it simple</span> appears in the
                request. Quotes are checked automatically before anything reaches your screen.
              </div>
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

interface LegendRowProps {
  icon: ReactNode;
  title: string;
  text: string;
  tone: "mint" | "amber" | "crimson";
}

function LegendRow({ icon, title, text, tone }: LegendRowProps) {
  const iconClass = {
    mint: "clay-pill-mint text-mint",
    amber: "clay-pill-amber text-amber",
    crimson: "clay-pill-crimson text-crimson",
  }[tone];

  return (
    <div className="flex items-start gap-3">
      <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${iconClass}`}>
        {icon}
      </span>
      <div>
        <p className="text-xs font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{text}</p>
      </div>
    </div>
  );
}
