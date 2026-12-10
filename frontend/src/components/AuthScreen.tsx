import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, User as UserIcon } from "lucide-react";
import type { User } from "../types";
import { ApiError, forgotPassword, login, resetPassword, signup } from "../lib/api";
import { useGsapReveal } from "../hooks/useGsapReveal";

type AuthMode = "login" | "signup" | "forgot" | "reset";

interface AuthScreenProps {
  onAuthenticated: (user: User, devVerifyToken?: string) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devResetToken, setDevResetToken] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement | null>(null);
  useGsapReveal(rootRef, [mode]);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || !hash.includes("access_token=")) return;
    const params = new URLSearchParams(hash.slice(1));
    const accessToken = params.get("access_token");
    const type = params.get("type");
    if (accessToken && type === "recovery") {
      setToken(accessToken);
      setMode("reset");
      setNotice("Enter your new password below.");
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } else if (accessToken && (type === "signup" || type === "email")) {
      setNotice("Email verified! You can sign in now.");
      setMode("login");
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
    setDevResetToken(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === "login") {
        const res = await login(email.trim(), password);
        onAuthenticated(res.user);
      } else if (mode === "signup") {
        const res = await signup(name.trim(), email.trim(), password);
        if (res.needs_email_verification) {
          setNotice(res.detail || "Check your email to confirm your account, then sign in.");
          setMode("login");
        } else {
          onAuthenticated(res.user, res.dev_verify_token);
        }
      } else if (mode === "forgot") {
        const res = await forgotPassword(email.trim());
        setNotice(res.detail);
        if (res.dev_reset_token) {
          setDevResetToken(res.dev_reset_token);
        }
        setMode("reset");
      } else if (mode === "reset") {
        const res = await resetPassword(token.trim(), password);
        setNotice(res.detail);
        setPassword("");
        setToken("");
        setDevResetToken(null);
        setMode("login");
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      ref={rootRef}
      className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 px-4 py-10 sm:px-8"
    >
      <div data-gsap="hero" className="text-center">
        <h1 className="font-headline text-[2.1rem] font-extrabold leading-[1.08] tracking-[-0.04em] sm:text-5xl">
          <span className="clay-text block">A vague request.</span>
          <span className="clay-text-accent mt-1 block">A brief you can trust.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink-soft">
          Sign in to generate quote-verified project briefs, save your history, and pick up where
          you left off.
        </p>
      </div>

      <section
        data-gsap="card"
        className="glass-surface w-full max-w-md overflow-hidden rounded-3xl p-6 sm:p-7"
        aria-label="Account authentication"
      >
        {(mode === "login" || mode === "signup") && (
          <div className="neu-well mb-5 grid grid-cols-2 gap-1.5 rounded-2xl p-1">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                mode === "login"
                  ? "clay-cobalt text-white"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                mode === "signup"
                  ? "clay-cobalt text-white"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              Create account
            </button>
          </div>
        )}

        {(mode === "forgot" || mode === "reset") && (
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-headline text-lg font-bold text-ink">
              {mode === "forgot" ? "Reset your password" : "Enter new password"}
            </h2>
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="text-xs font-semibold text-cobalt hover:underline"
            >
              Back to sign in
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="clay-pill-mint mb-4 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-mint"
          >
            {notice}
          </div>
        )}

        {devResetToken && mode === "reset" && (
          <div className="mb-4 rounded-2xl border border-cobalt/20 bg-cobalt-50/70 px-3.5 py-2.5 text-[11px] text-cobalt-700">
            <p className="font-bold">Local dev reset token:</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <code className="truncate font-mono text-[10px]">{devResetToken}</code>
              <button
                type="button"
                onClick={() => setToken(devResetToken)}
                className="shrink-0 rounded-lg bg-cobalt px-2 py-1 text-[10px] font-bold text-white"
              >
                Use token
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="clay-pill-crimson mb-4 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-crimson"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block text-xs font-bold text-ink-soft">
                Full name
              </label>
              <div className="relative">
                <UserIcon
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint"
                />
                <input
                  id="auth-name"
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="input-well w-full py-2.5 pl-10 pr-3 text-sm text-ink"
                  autoComplete="name"
                />
              </div>
            </div>
          )}

          {(mode === "login" || mode === "signup" || mode === "forgot") && (
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-bold text-ink-soft">
                Email address
              </label>
              <div className="relative">
                <Mail
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint"
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.com"
                  className="input-well w-full py-2.5 pl-10 pr-3 text-sm text-ink"
                  autoComplete="email"
                />
              </div>
            </div>
          )}

          {mode === "reset" && (
            <div>
              <label htmlFor="auth-token" className="mb-1.5 block text-xs font-bold text-ink-soft">
                Reset token
              </label>
              <div className="relative">
                <KeyRound
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint"
                />
                <input
                  id="auth-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste your reset token"
                  className="input-well w-full py-2.5 pl-10 pr-3 font-mono text-xs text-ink"
                  autoComplete="off"
                />
              </div>
            </div>
          )}

          {(mode === "login" || mode === "signup" || mode === "reset") && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="auth-password" className="text-xs font-bold text-ink-soft">
                  {mode === "reset" ? "New password" : "Password"}
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-[11px] font-semibold text-cobalt hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint"
                />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={mode === "login" ? 1 : 8}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "login" ? "Enter your password" : "At least 8 characters"}
                  className="input-well w-full py-2.5 pl-10 pr-10 text-sm text-ink"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="clay-primary flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-px disabled:opacity-50"
          >
            {loading
              ? "Please wait…"
              : mode === "login"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : mode === "forgot"
                    ? "Send reset link"
                    : "Update password"}
            <ArrowRight size={15} />
          </button>
        </form>
      </section>
    </main>
  );
}
