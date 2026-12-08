import { CheckCircle2, CircleHelp } from "lucide-react";
import type { Brief } from "../types";
import { highlightSegments } from "../lib/brief";

interface OriginalRequestProps {
  original: string;
  brief: Brief;
}

export function OriginalRequest({ original, brief }: OriginalRequestProps) {
  const segments = highlightSegments(original, brief);

  return (
    <article
      className="glass-surface flex flex-col gap-4 rounded-3xl p-5 sm:p-6"
      aria-labelledby="original-heading"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id="original-heading" className="font-headline text-lg font-bold text-ink">
          Original request
        </h2>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
          Never altered
        </span>
      </header>

      <div className="max-h-[340px] overflow-y-auto pr-1">
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
          {segments.length ? (
            segments.map((segment, index) => {
              if (segment.kind === "quote") {
                return (
                  <span key={index} className="quote-mark font-medium" title="Verified client quote">
                    {segment.text}
                  </span>
                );
              }
              if (segment.kind === "vague") {
                return (
                  <span key={index} className="vague-mark font-medium" title="Vague or subjective wording">
                    {segment.text}
                  </span>
                );
              }
              return <span key={index}>{segment.text}</span>;
            })
          ) : (
            <span className="text-ink-faint">The original request will appear here.</span>
          )}
        </p>
      </div>

      <footer className="flex flex-wrap items-center gap-4 border-t border-ink/10 pt-3 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 text-mint">
          <CheckCircle2 size={14} aria-hidden="true" />
          Verified quote
        </span>
        <span className="inline-flex items-center gap-1.5 text-crimson">
          <CircleHelp size={14} aria-hidden="true" />
          Vague wording
        </span>
      </footer>
    </article>
  );
}
