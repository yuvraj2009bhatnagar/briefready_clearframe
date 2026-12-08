import type { Brief } from "../types";

interface DeliverablesProps {
  brief: Brief;
  onToggle: (id: string) => void;
}

export function Deliverables({ brief, onToggle }: DeliverablesProps) {
  const done = brief.deliverables.filter((item) => item.done).length;
  const total = brief.deliverables.length;

  return (
    <section
      className="glass-surface flex flex-col gap-4 rounded-3xl p-5 sm:p-6"
      aria-labelledby="deliverables-heading"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id="deliverables-heading" className="font-headline text-base font-bold text-ink">
          Deliverables Checklist
        </h2>
        {total > 0 && (
          <span className="clay-pill-mint inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums text-mint">
            {done}/{total}
          </span>
        )}
      </header>

      <div className="flex flex-col gap-3">
        {brief.deliverables.map((item) => (
          <label
            key={item.id}
            className="flex cursor-pointer items-start gap-3 text-sm leading-snug text-ink"
          >
            <input
              type="checkbox"
              checked={item.done}
              onChange={() => onToggle(item.id)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-ink/30 bg-transparent accent-cobalt focus:ring-cobalt"
            />
            <span className={item.done ? "text-ink-faint line-through" : ""}>{item.text}</span>
          </label>
        ))}
        {!total && (
          <div className="rounded-2xl border border-dashed border-ink/15 px-3 py-5 text-center">
            <p className="text-xs text-muted">Deliverables appear when a requirement is clearly Confirmed.</p>
          </div>
        )}
      </div>

      {total > 0 && (
        <p className="mt-auto border-t border-ink/10 pt-3 text-[11px] text-muted">
          Built only from Confirmed requirements. Check items off as the work lands.
        </p>
      )}
    </section>
  );
}
