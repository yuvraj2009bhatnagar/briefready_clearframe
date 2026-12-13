import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

interface TourStep {
  /** CSS selector for the element to spotlight. Empty string centres the card. */
  target: string;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    target: "",
    title: "Here's your brief",
    body: "Your client's message is now a clear project brief. Let's walk through what each section means and how to use it.",
  },
  {
    target: "[data-tour='overview']",
    title: "Project brief",
    body: "A plain-language summary you can edit inline. Click any item on this page to change it — the overview updates as details are confirmed.",
  },
  {
    target: "[data-tour='scope']",
    title: "Scope clarity",
    body: "Live counts of what's Confirmed, Unclear, and Missing. They update automatically as you edit, reclassify, or resolve items.",
  },
  {
    target: "[data-tour='confirmed']",
    title: "Confirmed requirements",
    body: "Stated clearly and backed by the client's exact words. Hover a quote to see where it came from — edit, move, or delete any item.",
  },
  {
    target: "[data-tour='gaps']",
    title: "Unclear and missing",
    body: "Unclear items are mentioned but vague. Missing items are decisions nobody has made yet. Both are what you need to ask about next.",
  },
  {
    target: "[data-tour='actions']",
    title: "Deliverables and questions",
    body: "Check off deliverables as you agree them, then copy a ready-to-ask question list straight into your next client message.",
  },
  {
    target: "[data-tour='original']",
    title: "Original request",
    body: "The client's exact message, never altered. Verified quotes are underlined and vague wording is flagged so you can trust what you see.",
  },
  {
    target: "[data-tour='talk']",
    title: "Talk to Voice AI",
    body: "Open a voice conversation to fill the gaps. Answer naturally and BriefReady updates the brief as you go, with an undo if you change your mind.",
  },
  {
    target: "[data-tour='download-pdf']",
    title: "Export and share",
    body: "Download a client-ready PDF, or copy the whole brief and the question list from the nav — ready to send.",
  },
];

const GAP = 16;
const MARGIN = 16;
const PAD = 8;

interface WalkthroughProps {
  open: boolean;
  onClose: () => void;
}

function rectsEqual(a: DOMRect | null, b: DOMRect | null): boolean {
  if (!a || !b) return a === b;
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

export function Walkthrough({ open, onClose }: WalkthroughProps) {
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [tipSize, setTipSize] = useState({ width: 340, height: 200 });
  const tipRef = useRef<HTMLDivElement | null>(null);

  // Keep only the steps whose targets actually exist on the current screen.
  useEffect(() => {
    if (!open) return;
    setSteps(STEPS.filter((step) => !step.target || document.querySelector(step.target)));
    setIndex(0);
    setRect(null);
  }, [open]);

  const current = steps[index];
  const targetSelector = current?.target ?? "";

  // Track the highlighted element frame-by-frame so the spotlight follows
  // scrolling and the page's entrance animations.
  useEffect(() => {
    if (!open || !targetSelector) {
      setRect(null);
      return;
    }
    let frame = 0;
    const tick = () => {
      const element = document.querySelector(targetSelector);
      const next = element ? element.getBoundingClientRect() : null;
      setRect((previous) => (rectsEqual(previous, next) ? previous : next));
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [open, targetSelector]);

  // Bring the target into view whenever the step changes.
  useEffect(() => {
    if (!open || !targetSelector) return;
    const element = document.querySelector(targetSelector);
    element?.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
  }, [open, targetSelector]);

  // Measure the card so placement never covers the highlighted element.
  useLayoutEffect(() => {
    if (!open) return;
    const element = tipRef.current;
    if (!element) return;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    setTipSize((previous) =>
      previous.width === width && previous.height === height
        ? previous
        : { width, height },
    );
  }, [open, index, steps]);

  const close = useCallback(() => onClose(), [onClose]);
  const next = useCallback(
    () => setIndex((value) => Math.min(value + 1, Math.max(steps.length - 1, 0))),
    [steps.length],
  );
  const previous = useCallback(() => setIndex((value) => Math.max(value - 1, 0)), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      else if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") previous();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, close, next, previous]);

  if (!open || !current) return null;

  const isLast = index === steps.length - 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const hole = rect
    ? {
        top: Math.max(0, rect.top - PAD),
        left: Math.max(0, rect.left - PAD),
        right: Math.min(vw, rect.right + PAD),
        bottom: Math.min(vh, rect.bottom + PAD),
      }
    : null;

  let cardTop: number;
  let cardLeft: number;
  if (hole) {
    const spaceBelow = vh - hole.bottom;
    const spaceAbove = hole.top;
    const placeBelow =
      spaceBelow >= tipSize.height + GAP + MARGIN || spaceBelow >= spaceAbove;
    cardTop = placeBelow ? hole.bottom + GAP : hole.top - tipSize.height - GAP;
    cardLeft = hole.left + (hole.right - hole.left) / 2 - tipSize.width / 2;
  } else {
    cardTop = (vh - tipSize.height) / 2;
    cardLeft = (vw - tipSize.width) / 2;
  }
  cardLeft = Math.min(Math.max(MARGIN, cardLeft), Math.max(MARGIN, vw - tipSize.width - MARGIN));
  cardTop = Math.min(Math.max(MARGIN, cardTop), Math.max(MARGIN, vh - tipSize.height - MARGIN));

  return (
    <>
      {hole ? (
        <>
          <div
            className="fixed inset-x-0 top-0 z-[95] bg-slate-950/60"
            style={{ height: hole.top }}
          />
          <div
            className="fixed inset-x-0 bottom-0 z-[95] bg-slate-950/60"
            style={{ height: Math.max(0, vh - hole.bottom) }}
          />
          <div
            className="fixed left-0 z-[95] bg-slate-950/60"
            style={{ top: hole.top, height: Math.max(0, hole.bottom - hole.top), width: hole.left }}
          />
          <div
            className="fixed right-0 z-[95] bg-slate-950/60"
            style={{
              top: hole.top,
              height: Math.max(0, hole.bottom - hole.top),
              width: Math.max(0, vw - hole.right),
            }}
          />
          <div
            className="pointer-events-none fixed z-[96] rounded-xl ring-2 ring-white/80"
            style={{
              top: hole.top,
              left: hole.left,
              width: Math.max(0, hole.right - hole.left),
              height: Math.max(0, hole.bottom - hole.top),
            }}
          />
        </>
      ) : (
        <div className="fixed inset-0 z-[95] bg-slate-950/60" />
      )}

      <div
        ref={tipRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="glass-surface fixed z-[100] rounded-2xl p-4 shadow-2xl sm:p-5"
        style={{ top: cardTop, left: cardLeft, width: "min(340px, calc(100vw - 32px))" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-cobalt">
              Tour · {index + 1} of {steps.length}
            </p>
            <h2
              id="tour-title"
              className="mt-1 font-headline text-lg font-bold leading-tight tracking-tight text-ink"
            >
              {current.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="icon-button shrink-0"
            aria-label="Close tour"
          >
            <X size={15} />
          </button>
        </div>

        <p id="tour-body" className="mt-2 text-xs leading-relaxed text-ink-soft">
          {current.body}
        </p>

        <div className="mt-3 flex items-center gap-1.5" aria-label="Tour progress">
          {steps.map((step, stepIndex) => (
            <button
              key={step.title}
              type="button"
              onClick={() => setIndex(stepIndex)}
              aria-label={`Go to step ${stepIndex + 1}: ${step.title}`}
              aria-current={stepIndex === index}
              className={`h-1.5 rounded-full transition-all ${
                stepIndex === index ? "w-5 bg-cobalt" : "w-1.5 bg-ink/20 hover:bg-ink/35"
              }`}
            />
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={close}
            className="text-[11px] font-semibold text-ink-faint transition hover:text-ink"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={previous}
                className="glass-surface inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              >
                <ArrowLeft size={13} aria-hidden="true" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={isLast ? close : next}
              className="clay-primary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            >
              {isLast ? "Done" : "Next"}
              {!isLast && <ArrowRight size={13} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
