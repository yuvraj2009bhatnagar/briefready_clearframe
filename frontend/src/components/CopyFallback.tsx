import { useEffect, useRef } from "react";
import { Copy, X } from "lucide-react";

interface CopyFallbackProps {
  text: string;
  open: boolean;
  onClose: () => void;
}

export function CopyFallback({ text, open, onClose }: CopyFallbackProps) {
  const textarea = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => {
      textarea.current?.focus();
      textarea.current?.select();
    }, 50);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
      <div
        className="glass-surface w-full max-w-xl rounded-3xl p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-fallback-title"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Clipboard fallback</p>
            <h2 id="copy-fallback-title" className="mt-1 font-headline text-lg font-bold tracking-tight text-ink">
              Select all, then copy
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Your browser blocked direct clipboard access. The text is selected below.
              Press Ctrl / ⌘ + C, or use the button.
            </p>
          </div>
          <button type="button" onClick={onClose} className="icon-button" aria-label="Close clipboard fallback">
            <X size={16} />
          </button>
        </div>

        <textarea
          ref={textarea}
          readOnly
          value={text}
          rows={14}
          className="neu-well mt-4 w-full resize-none rounded-2xl px-3 py-3 text-xs leading-relaxed text-ink outline-none focus:ring-2 focus:ring-cobalt"
          aria-label="Brief text to copy"
        />
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="ghost-button !rounded-full">
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              textarea.current?.focus();
              textarea.current?.select();
            }}
            className="clay-cobalt inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
          >
            <Copy size={13} aria-hidden="true" />
            Select all
          </button>
        </div>
      </div>
    </div>
  );
}
