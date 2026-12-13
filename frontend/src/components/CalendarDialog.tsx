import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CalendarPlus, X } from "lucide-react";
import type { BriefItem } from "../types";
import {
  buildGoogleCalendarUrl,
  deadlineLabel,
  parseDeadline,
} from "../lib/calendar";

interface CalendarDialogProps {
  item: BriefItem;
  onClose: () => void;
}

export function CalendarDialog({ item, onClose }: CalendarDialogProps) {
  const deadline = useMemo(
    () => parseDeadline(`${item.text}. ${item.quote}`),
    [item],
  );

  const [title, setTitle] = useState(() => item.text.slice(0, 120));
  const [date, setDate] = useState(() => deadline?.date ?? "");
  const [time, setTime] = useState(() => deadline?.time ?? "");
  const [allDay, setAllDay] = useState(() => !deadline?.time);
  const [details, setDetails] = useState(() =>
    item.quote ? `Client said: “${item.quote}”` : "",
  );
  const titleField = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => titleField.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const canSubmit = Boolean(date) && (allDay || Boolean(time));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    const url = buildGoogleCalendarUrl({
      title: title.trim() || item.text,
      date,
      time: allDay ? null : time,
      details,
    });
    window.open(url, "_blank", "noopener,noreferrer");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="glass-surface relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-dialog-title"
        aria-describedby="calendar-dialog-help"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="clay-cobalt grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white">
              <CalendarPlus size={18} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="calendar-dialog-title"
                className="font-headline text-lg font-bold leading-tight tracking-tight text-ink"
              >
                Add deadline to Google Calendar
              </h2>
              <p id="calendar-dialog-help" className="mt-1 text-xs leading-relaxed text-muted">
                Review the event, then open it in Google Calendar. Nothing is saved until you
                confirm there.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="icon-button"
            aria-label="Close calendar options"
          >
            <X size={16} />
          </button>
        </div>

        <form className="mt-4 space-y-3" onSubmit={submit}>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              Event title
            </span>
            <input
              ref={titleField}
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              className="w-full rounded-2xl border border-ink/10 bg-white/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-cobalt/50 focus:outline-none focus:ring-2 focus:ring-cobalt/20 dark:bg-white/5"
            />
          </label>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                Date
              </span>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
                className="w-full rounded-2xl border border-ink/10 bg-white/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-cobalt/50 focus:outline-none focus:ring-2 focus:ring-cobalt/20 dark:bg-white/5"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                Time
              </span>
              <input
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                disabled={allDay}
                required={!allDay}
                className="w-full rounded-2xl border border-ink/10 bg-white/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-cobalt/50 focus:outline-none focus:ring-2 focus:ring-cobalt/20 disabled:opacity-50 dark:bg-white/5"
              />
            </label>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-soft">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(event) => setAllDay(event.target.checked)}
              className="h-4 w-4 rounded border-ink/20 text-cobalt focus:ring-cobalt/30"
            />
            All-day event
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              Notes
            </span>
            <textarea
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Anything to remember about this deadline…"
              className="w-full resize-none rounded-2xl border border-ink/10 bg-white/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-cobalt/50 focus:outline-none focus:ring-2 focus:ring-cobalt/20 dark:bg-white/5"
            />
          </label>

          <p className="text-[11px] leading-relaxed text-ink-faint">
            {date
              ? deadlineLabel(date, allDay ? null : time || null)
              : "Pick the date this needs to be finished by."}
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="glass-surface rounded-full px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="clay-primary inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CalendarPlus size={15} aria-hidden="true" />
              Open Google Calendar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
