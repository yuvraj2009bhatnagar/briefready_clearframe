import { useRef } from "react";
import { Sparkles, TimerReset } from "lucide-react";
import { useGsapReveal } from "../hooks/useGsapReveal";

interface LoadingStateProps {
  original: string;
  warming?: boolean;
}

export function LoadingState({ original, warming = false }: LoadingStateProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  useGsapReveal(rootRef, []);

  return (
    <main ref={rootRef} className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-16 pt-10 sm:px-8">
      <div data-gsap="hero" className="mx-auto max-w-lg text-center">
        <span className="clay-pill-cobalt inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-cobalt-700">
          <Sparkles size={12} className="animate-pulse" aria-hidden="true" />
          Reading the request
        </span>
        <h1 className="mt-4 font-headline text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Separating what is clear from what is not.
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-muted sm:text-sm">
          Every quote is being checked character by character against the original text.
        </p>
        {warming && (
          <p className="clay-pill-amber mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-amber">
            <TimerReset size={12} className="animate-pulse" aria-hidden="true" />
            Waking the server — the first request can take up to a minute.
          </p>
        )}
      </div>

      <div className="mx-auto mt-8 grid max-w-6xl gap-6 lg:grid-cols-12">
        <div data-gsap="card" className="glass-surface rounded-3xl p-6 lg:col-span-8">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton mt-4 h-7 w-3/4" />
          <div className="skeleton mt-2 h-4 w-1/2" />
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="neu-well rounded-2xl p-4">
                <div className="skeleton h-3 w-20" />
                <div className="skeleton mt-3 h-4 w-full" />
                <div className="skeleton mt-2 h-4 w-4/5" />
                <div className="skeleton mt-4 h-10 w-full" />
              </div>
            ))}
          </div>
        </div>
        <div data-gsap="card" className="glass-surface rounded-3xl p-6 lg:col-span-4">
          <div className="skeleton h-3 w-20" />
          <div className="mt-4 flex items-center gap-4">
            <div className="skeleton h-16 w-16 !rounded-full" />
            <div className="flex-1">
              <div className="skeleton h-4 w-2/3" />
              <div className="skeleton mt-2 h-3 w-1/2" />
            </div>
          </div>
          <div className="mt-5 space-y-2">
            <div className="skeleton h-7 w-full" />
            <div className="skeleton h-7 w-full" />
            <div className="skeleton h-7 w-full" />
          </div>
        </div>
        <div data-gsap="card" className="glass-surface rounded-3xl p-6 lg:col-span-8">
          <div className="skeleton h-4 w-28" />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="skeleton h-28 w-full !rounded-2xl" />
            ))}
          </div>
          <div className="skeleton mt-4 h-24 w-full !rounded-2xl" />
        </div>
        <div data-gsap="card" className="glass-surface rounded-3xl p-6 lg:col-span-4">
          <div className="skeleton h-4 w-32" />
          <div className="skeleton mt-4 h-32 w-full !rounded-2xl" />
          <div className="skeleton mt-4 h-24 w-full !rounded-2xl" />
        </div>
      </div>

      <p className="mx-auto mt-6 max-w-xl truncate rounded-full border border-ink/10 bg-white/20 px-4 py-2 text-center text-[10px] text-muted">
        “{original}”
      </p>
    </main>
  );
}
