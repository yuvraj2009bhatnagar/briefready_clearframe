import { useEffect, useState } from "react";
import { Loader2, TimerReset } from "lucide-react";

interface ScreenLoaderProps {
  warming?: boolean;
}

export function ScreenLoader({ warming = false }: ScreenLoaderProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4 py-10">
      <div
        role="status"
        aria-live="polite"
        className="glass-surface w-full rounded-3xl p-8 text-center"
      >
        <div className="relative mx-auto grid h-16 w-16 place-items-center">
          <span className="absolute inset-0 rounded-full border-2 border-cobalt/15" aria-hidden="true" />
          <Loader2 size={26} className="animate-spin text-cobalt" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-headline text-lg font-extrabold tracking-tight text-ink">
          {warming ? "Waking the server" : "Opening BriefReady"}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          {warming
            ? "The free plan sleeps when it is idle. The first visit can take up to a minute — this page continues on its own."
            : "Loading your session and saved briefs."}
        </p>
        {warming && (
          <p className="clay-pill-amber mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-amber">
            <TimerReset size={12} aria-hidden="true" />
            {elapsed}s so far
          </p>
        )}
      </div>
    </main>
  );
}
