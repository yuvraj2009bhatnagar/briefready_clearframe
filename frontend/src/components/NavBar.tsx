import {
  ClipboardList,
  Compass,
  Copy,
  FileDown,
  History,
  LogIn,
  LogOut,
  Mic,
  Moon,
  RotateCcw,
  Sun,
  User as UserIcon,
} from "lucide-react";
import type { User } from "../types";
import { Logo } from "./Logo";

interface NavBarProps {
  mode: "auth" | "input" | "result" | "loading" | "history" | "account";
  theme: "light" | "dark";
  user: User | null;
  onToggleTheme: () => void;
  onHome: () => void;
  onSignIn?: () => void;
  onHistory?: () => void;
  onAccount?: () => void;
  onLogout?: () => void;
  onTalk?: () => void;
  onDownloadPdf?: () => void;
  onCopyQuestions?: () => void;
  onCopyBrief?: () => void;
  onNewRequest?: () => void;
  onTour?: () => void;
}

export function NavBar({
  mode,
  theme,
  user,
  onToggleTheme,
  onHome,
  onSignIn,
  onHistory,
  onAccount,
  onLogout,
  onTalk,
  onDownloadPdf,
  onCopyQuestions,
  onCopyBrief,
  onNewRequest,
  onTour,
}: NavBarProps) {
  return (
    <header className="sticky top-0 z-40 w-full px-3 pt-3 sm:px-8 sm:pt-6">
      <nav
        aria-label="Primary"
        className="glass-surface mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-full px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3"
      >
        <Logo onClick={onHome} />

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onToggleTheme}
            className="icon-button !h-9 !w-9"
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            title={theme === "light" ? "Dark theme" : "Light theme"}
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          {user && onTour && (
            <button
              type="button"
              onClick={onTour}
              className="icon-button !h-9 !w-9"
              aria-label="Take the guided tour"
              title="Guided tour"
            >
              <Compass size={15} />
            </button>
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
                data-tour="talk"
                onClick={onTalk}
                className="clay-cobalt inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt sm:px-4 sm:text-sm"
              >
                <Mic size={15} aria-hidden="true" />
                <span className="hidden md:inline">Talk to Voice AI</span>
                <span className="md:hidden">Talk</span>
              </button>
              <button
                type="button"
                data-tour="copy-questions"
                onClick={onCopyQuestions}
                className="glass-surface hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt lg:inline-flex"
              >
                <ClipboardList size={15} aria-hidden="true" />
                Copy questions
              </button>
              <button
                type="button"
                data-tour="download-pdf"
                onClick={onDownloadPdf}
                className="glass-surface inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt sm:px-4 sm:text-sm"
              >
                <FileDown size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Download PDF</span>
                <span className="sm:hidden">PDF</span>
              </button>
              <button
                type="button"
                data-tour="copy-brief"
                onClick={onCopyBrief}
                className="clay-primary inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt sm:px-5 sm:py-2.5 sm:text-sm"
              >
                <Copy size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Copy brief</span>
                <span className="sm:hidden">Copy</span>
              </button>
            </>
          )}

          {!user && mode !== "auth" && onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="clay-cobalt inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-transform hover:-translate-y-px"
            >
              <LogIn size={14} aria-hidden="true" />
              Sign in
            </button>
          )}

          {user && (
            <>
              <button
                type="button"
                onClick={onHistory}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition ${
                  mode === "history"
                    ? "clay-pill-cobalt text-cobalt-700"
                    : "text-ink-soft hover:bg-white/50 hover:text-ink dark:hover:bg-white/10"
                }`}
                title="Saved briefs"
              >
                <History size={14} aria-hidden="true" />
                <span className="hidden sm:inline">History</span>
              </button>
              <button
                type="button"
                onClick={onAccount}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition ${
                  mode === "account"
                    ? "clay-pill-cobalt text-cobalt-700"
                    : "neu-well text-ink-soft hover:text-ink"
                }`}
                title={user.email}
              >
                <UserIcon size={14} aria-hidden="true" />
                <span className="hidden max-w-[100px] truncate md:inline">{user.name}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="icon-button !h-9 !w-9 text-ink-faint hover:!text-crimson"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={15} />
              </button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
