import { useEffect, useRef } from "react";
import gsap from "gsap";
import { CheckCircle2, CircleHelp, CircleX } from "lucide-react";
import type { Brief } from "../types";
import { counts } from "../lib/brief";
import { prefersReducedMotion } from "../hooks/useGsapReveal";

interface ScoreSnapshotProps {
  brief: Brief;
}

export function ScoreSnapshot({ brief }: ScoreSnapshotProps) {
  const totals = counts(brief);
  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = gridRef.current;
    if (!root || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const pills = root.querySelectorAll("[data-pill]");
      gsap.fromTo(
        pills,
        { scale: 0.86, y: 14, opacity: 0 },
        {
          scale: 1,
          y: 0,
          opacity: 1,
          duration: 0.55,
          stagger: 0.09,
          delay: 0.15,
          ease: "back.out(1.6)",
          clearProps: "transform,opacity",
        },
      );

      root.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const target = Number(el.dataset.count || 0);
        const counter = { value: 0 };
        gsap.to(counter, {
          value: target,
          duration: 0.65,
          delay: 0.2,
          ease: "power2.out",
          onUpdate: () => {
            el.textContent = String(Math.round(counter.value));
          },
        });
      });
    }, root);

    return () => ctx.revert();
  }, [totals.confirmed, totals.unclear, totals.missing]);

  const jump = (section: "confirmed" | "unclear" | "missing") => {
    document.getElementById(`${section}-section`)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  return (
    <aside
      className="glass-surface flex h-full flex-col justify-between gap-4 rounded-3xl p-5 sm:p-6"
      aria-labelledby="scope-clarity-title"
    >
      <h2 id="scope-clarity-title" className="font-headline text-base font-bold text-ink">
        Scope clarity
      </h2>
      <div ref={gridRef} className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          data-pill
          onClick={() => jump("confirmed")}
          className="clay-pill-mint flex flex-col items-center gap-1 rounded-2xl p-3 text-center transition-transform duration-200 hover:-translate-y-1 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint"
          aria-label={`${totals.confirmed} confirmed requirements. Jump to section.`}
        >
          <CheckCircle2 size={18} className="text-mint" aria-hidden="true" />
          <span
            data-count={totals.confirmed}
            className="font-headline text-lg font-extrabold tabular-nums text-mint"
          >
            {totals.confirmed}
          </span>
          <span className="text-xs font-semibold text-mint">Confirmed</span>
        </button>
        <button
          type="button"
          data-pill
          onClick={() => jump("unclear")}
          className="clay-pill-amber flex flex-col items-center gap-1 rounded-2xl p-3 text-center transition-transform duration-200 hover:-translate-y-1 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          aria-label={`${totals.unclear} unclear items. Jump to section.`}
        >
          <CircleHelp size={18} className="text-amber" aria-hidden="true" />
          <span
            data-count={totals.unclear}
            className="font-headline text-lg font-extrabold tabular-nums text-amber"
          >
            {totals.unclear}
          </span>
          <span className="text-xs font-semibold text-amber">Unclear</span>
        </button>
        <button
          type="button"
          data-pill
          onClick={() => jump("missing")}
          className="clay-pill-crimson flex flex-col items-center gap-1 rounded-2xl p-3 text-center transition-transform duration-200 hover:-translate-y-1 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson"
          aria-label={`${totals.missing} missing decisions. Jump to section.`}
        >
          <CircleX size={18} className="text-crimson" aria-hidden="true" />
          <span
            data-count={totals.missing}
            className="font-headline text-lg font-extrabold tabular-nums text-crimson"
          >
            {totals.missing}
          </span>
          <span className="text-xs font-semibold text-crimson">Missing</span>
        </button>
      </div>
      <p className="text-[11px] font-medium leading-relaxed text-muted">
        Every count updates live as you edit, reclassify, or resolve an item.
      </p>
    </aside>
  );
}
