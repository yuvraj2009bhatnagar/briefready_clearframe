import { useEffect, useRef } from "react";

interface OverviewCardProps {
  value: string;
  onChange: (value: string) => void;
}

export function OverviewCard({ value, onChange }: OverviewCardProps) {
  const field = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.max(76, element.scrollHeight)}px`;
  }, [value]);

  return (
    <article
      className="glass-surface flex h-full flex-col justify-between gap-3 rounded-3xl p-5 sm:p-6"
      aria-labelledby="overview-title"
    >
      <div className="flex items-center justify-between gap-3">
        <h1
          id="overview-title"
          className="font-headline text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
        >
          Project brief
        </h1>
        <span className="hidden text-xs font-semibold text-muted sm:inline">
          Click any item to edit inline
        </span>
      </div>

      <label htmlFor="project-overview" className="sr-only">
        Project overview
      </label>
      <textarea
        ref={field}
        id="project-overview"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Write a one-sentence overview of the request…"
        className="neu-well min-h-[76px] w-full resize-none rounded-2xl p-4 text-sm leading-relaxed text-ink outline-none focus:ring-2 focus:ring-cobalt"
        rows={2}
      />
      <p className="text-[11px] font-medium text-muted">
        <span className="sm:hidden">Tap any item to edit inline · </span>
        This summary updates as details are confirmed and stays editable.
      </p>
    </article>
  );
}
