import { AlertTriangle, ArrowLeft, FileText, RefreshCw } from "lucide-react";

interface ErrorStateProps {
  message: string;
  original: string;
  onRetry: () => void;
  onEdit: () => void;
  onLoadSample: () => void;
}

export function ErrorState({ message, original, onRetry, onEdit, onLoadSample }: ErrorStateProps) {
  return (
    <main className="relative z-10 mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col justify-center px-4 py-12 sm:px-8">
      <div className="glass-surface overflow-hidden rounded-3xl">
        <div className="border-b border-ink/10 bg-crimson-50/60 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="clay-pill-crimson grid h-9 w-9 place-items-center rounded-2xl text-crimson">
              <AlertTriangle size={18} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-crimson">
                Brief not generated
              </p>
              <h1 className="font-headline text-lg font-bold tracking-tight text-ink">
                That didn&apos;t go through.
              </h1>
            </div>
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-sm leading-relaxed text-ink-soft">{message}</p>
          <div className="neu-well mt-4 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-2xl p-3 text-xs leading-relaxed text-muted">
            {original || "Your request text is preserved here."}
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onRetry}
              className="clay-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold text-white"
            >
              <RefreshCw size={14} aria-hidden="true" />
              Try again
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="ghost-button flex-1 justify-center !rounded-full"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Edit request
            </button>
          </div>
          <button
            type="button"
            onClick={onLoadSample}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-[11px] font-semibold text-muted transition hover:bg-white/30 hover:text-ink"
          >
            <FileText size={11} aria-hidden="true" />
            Try the sample request instead
          </button>
        </div>
      </div>
    </main>
  );
}
