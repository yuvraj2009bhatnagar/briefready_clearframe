import { useEffect, useRef, useState } from "react";
import { FileDown, X } from "lucide-react";

export interface PdfDetails {
  preparedBy: string;
  preparedFor: string;
  projectTitle: string;
}

interface PdfOptionsDialogProps {
  open: boolean;
  defaultPreparedBy?: string;
  busy?: boolean;
  onClose: () => void;
  onGenerate: (details: PdfDetails) => void;
}

const EMPTY: PdfDetails = {
  preparedBy: "",
  preparedFor: "",
  projectTitle: "",
};

export function PdfOptionsDialog({
  open,
  defaultPreparedBy = "",
  busy = false,
  onClose,
  onGenerate,
}: PdfOptionsDialogProps) {
  const [details, setDetails] = useState<PdfDetails>(EMPTY);
  const firstField = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDetails({ ...EMPTY, preparedBy: defaultPreparedBy });
    const timer = window.setTimeout(() => firstField.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open, defaultPreparedBy]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const update = (key: keyof PdfDetails, value: string) => {
    setDetails((current) => ({ ...current, [key]: value }));
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="glass-surface relative w-full max-w-md overflow-hidden rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-options-title"
        aria-describedby="pdf-options-help"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="clay-cobalt grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white">
              <FileDown size={18} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="pdf-options-title"
                className="font-headline text-lg font-bold leading-tight tracking-tight text-ink"
              >
                Make a client-ready summary
              </h2>
              <p id="pdf-options-help" className="mt-1 text-xs leading-relaxed text-muted">
                A warm, plain-language PDF you can send to your client. Every field is optional.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="icon-button"
            aria-label="Close PDF options"
          >
            <X size={16} />
          </button>
        </div>

        <form
          className="mt-5 space-y-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            onGenerate({
              preparedBy: details.preparedBy.trim(),
              preparedFor: details.preparedFor.trim(),
              projectTitle: details.projectTitle.trim(),
            });
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              Project title
            </span>
            <input
              ref={firstField}
              type="text"
              value={details.projectTitle}
              onChange={(event) => update("projectTitle", event.target.value)}
              placeholder="e.g. New bakery website"
              maxLength={80}
              disabled={busy}
              className="w-full rounded-2xl border border-ink/10 bg-white/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-cobalt/50 focus:outline-none focus:ring-2 focus:ring-cobalt/20 disabled:opacity-60 dark:bg-white/5"
            />
          </label>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                Prepared by
              </span>
              <input
                type="text"
                value={details.preparedBy}
                onChange={(event) => update("preparedBy", event.target.value)}
                placeholder="Your name"
                maxLength={80}
                disabled={busy}
                className="w-full rounded-2xl border border-ink/10 bg-white/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-cobalt/50 focus:outline-none focus:ring-2 focus:ring-cobalt/20 disabled:opacity-60 dark:bg-white/5"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                Prepared for
              </span>
              <input
                type="text"
                value={details.preparedFor}
                onChange={(event) => update("preparedFor", event.target.value)}
                placeholder="Client name"
                maxLength={80}
                disabled={busy}
                className="w-full rounded-2xl border border-ink/10 bg-white/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-cobalt/50 focus:outline-none focus:ring-2 focus:ring-cobalt/20 disabled:opacity-60 dark:bg-white/5"
              />
            </label>
          </div>

          <p className="text-[11px] leading-relaxed text-ink-faint">
            Leave anything blank and it simply won't appear in the PDF. The summary uses the brief you
            see on screen, so any edits you've made are included.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="glass-surface rounded-full px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="clay-primary inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:opacity-60"
            >
              <FileDown size={15} aria-hidden="true" />
              {busy ? "Preparing…" : "Create PDF"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
