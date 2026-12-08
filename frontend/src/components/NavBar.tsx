import { ClipboardList, Copy, Moon, RotateCcw, Sun } from "lucide-react";
import { Logo } from "./Logo";

interface NavBarProps {
  mode: "input" | "result" | "loading";
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onHome: () => void;
  onCopyQuestions?: () => void;
  onCopyBrief?: () => void;
  onNewRequest?: () => void;
}

export function NavBar({
  mode,
  theme,
  onToggleTheme,
  onHome,
  onCopyQuestions,
  onCopyBrief,
  onNewRequest,
}: NavBarProps) {
  return (
    <header className="sticky top-0 z-40 w-full px-3 pt-3 sm:px-8 sm:pt-6">
      <nav
        aria-label="Primary"
        className="glass-surface mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-full px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3"
      >
        <Logo onClick={onHome} />

        <div className="flex items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            onClick={onToggleTheme}
            className="icon-button !h-9 !w-9"
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            title={theme === "light" ? "Dark theme" : "Light theme"}
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          {mode === "input" && (
            <a
              href="#how-it-works"
              className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-ink-soft transition hover:bg-white/50 hover:text-ink dark:hover:bg-white/10 sm:px-3"
            >
              How it works
            </a>
          )}

          {mode === "loading" && (
            <span className="rounded-full border border-cobalt/20 bg-cobalt-50 px-3 py-1.5 text-[11px] font-semibold text-cobalt-700">
              Reading the request…
            </span>
          )}

          {mode === "result" && (
            <>
              {onNewRequest && (
                <button
                  type="button"
                  onClick={onNewRequest}
                  className="icon-button hidden !h-9 !w-9 sm:grid"
                  aria-label="Start a new request"
                  title="New request"
                >
                  <RotateCcw size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={onCopyQuestions}
                className="glass-surface hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt lg:inline-flex"
              >
                <ClipboardList size={15} aria-hidden="true" />
                Copy questions
              </button>
              <button
                type="button"
                onClick={onCopyBrief}
                className="clay-primary inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt sm:px-5 sm:py-2.5 sm:text-sm"
              >
                <Copy size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Copy brief</span>
                <span className="sm:hidden">Copy</span>
              </button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
