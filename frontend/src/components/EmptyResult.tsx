import { ArrowLeft, FileQuestion, Sparkles } from "lucide-react";

interface EmptyResultProps {
  overview: string;
  original: string;
  onLoadSample: () => void;
  onEdit: () => void;
}

export function EmptyResult({ overview, original, onLoadSample, onEdit }: EmptyResultProps) {
  return (
    <main className="relative z-10 mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col justify-center px-4 py-12 sm:px-8">
      <div className="glass-surface overflow-hidden rounded-3xl text-center">
        <div className="relative border-b border-ink/10 bg-gradient-to-br from-cobalt-50/80 via-white/20 to-tangerine-50/70 px-5 py-8">
          <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-cobalt/20 blur-2xl" />
          <span className="relative mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/70 text-cobalt shadow-soft">
            <FileQuestion size={22} aria-hidden="true" />
          </span>
          <h1 className="relative mt-3 font-headline text-xl font-extrabold tracking-tight text-ink">
            This doesn&apos;t look like a project request.
          </h1>
          <p className="relative mx-auto mt-2 max-w-md text-xs leading-relaxed text-muted">
            {overview || "There isn't enough project detail to build a brief from."}
          </p>
        </div>
        <div className="p-5">
          {original && (
            <p className="neu-well max-h-32 overflow-y-auto whitespace-pre-wrap rounded-2xl p-3 text-left text-[11px] leading-relaxed text-muted">
              {original}
            </p>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
            Try a request that names something to build, like a website, app, logo, or campaign.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onLoadSample}
              className="clay-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold text-white"
            >
              <Sparkles size={14} aria-hidden="true" />
              Load the sample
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
        </div>
      </div>
    </main>
  );
}
