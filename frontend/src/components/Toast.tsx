import { useEffect, useRef } from "react";
import { Check, X } from "lucide-react";
import type { ToastState } from "../types";

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!toast) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(onDismiss, toast.action ? 6500 : 3200);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div
      className="fixed right-3 top-24 z-[80] w-[calc(100%-1.5rem)] max-w-sm animate-rise sm:right-8"
      role="status"
      aria-live="polite"
    >
      <div className="glass-surface flex items-center gap-3 rounded-full px-4 py-2.5 text-sm text-ink shadow-2xl">
        <span className="clay-pill-mint grid h-7 w-7 shrink-0 place-items-center rounded-full text-mint">
          <Check size={14} strokeWidth={2.8} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 text-xs font-semibold leading-snug sm:text-sm">
          {toast.message}
        </span>
        {toast.actionLabel && toast.action && (
          <button
            type="button"
            className="shrink-0 rounded-full bg-cobalt-50 px-2.5 py-1 text-[11px] font-bold text-cobalt-700 transition hover:bg-cobalt-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            onClick={() => {
              toast.action?.();
              onDismiss();
            }}
          >
            {toast.actionLabel}
          </button>
        )}
        <button
          type="button"
          className="shrink-0 rounded-full p-1 text-muted transition hover:bg-white/40 hover:text-ink dark:hover:bg-white/10"
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
