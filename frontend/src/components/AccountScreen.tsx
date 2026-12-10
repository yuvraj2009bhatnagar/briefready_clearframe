import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { CheckCircle2, KeyRound, Lock, MailCheck, ShieldAlert, Trash2, User as UserIcon } from "lucide-react";
import type { User } from "../types";
import {
  ApiError,
  changePassword,
  deleteAccount,
  resendVerification,
  updateProfile,
  verifyEmail,
} from "../lib/api";
import { useGsapReveal } from "../hooks/useGsapReveal";

interface AccountScreenProps {
  user: User;
  pendingVerifyToken?: string | null;
  onUserUpdate: (user: User) => void;
  onDeleted: () => void;
  onNotice: (message: string) => void;
}

export function AccountScreen({
  user,
  pendingVerifyToken,
  onUserUpdate,
  onDeleted,
  onNotice,
}: AccountScreenProps) {
  const [name, setName] = useState(user.name);
  const [savingProfile, setSavingProfile] = useState(false);

  const [verifyToken, setVerifyToken] = useState(pendingVerifyToken || "");
  const [devVerifyToken, setDevVerifyToken] = useState<string | null>(pendingVerifyToken || null);
  const [verifying, setVerifying] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const [deletePassword, setDeletePassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement | null>(null);
  useGsapReveal(rootRef, []);

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingProfile(true);
    try {
      const res = await updateProfile(name.trim());
      onUserUpdate(res.user);
      onNotice("Profile updated.");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setVerifying(true);
    try {
      const res = await verifyEmail(verifyToken.trim());
      onUserUpdate({ ...user, email_verified: true });
      setVerifyToken("");
      setDevVerifyToken(null);
      onNotice(res.detail);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not verify email.");
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    try {
      const res = await resendVerification();
      if (res.dev_verify_token) {
        setDevVerifyToken(res.dev_verify_token);
        setVerifyToken(res.dev_verify_token);
      }
      onNotice(res.detail);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not request verification token.");
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setChangingPassword(true);
    try {
      const res = await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      onNotice(res.detail);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not change password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setDeleting(true);
    try {
      await deleteAccount(deletePassword);
      onDeleted();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not delete account.");
      setDeleting(false);
    }
  };

  return (
    <main ref={rootRef} className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
      <div data-gsap="hero">
        <h1 className="font-headline text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Account Settings
        </h1>
        <p className="mt-1 text-xs text-muted sm:text-sm">
          Manage your profile, security credentials, and saved data.
        </p>
      </div>

      {error && (
        <div role="alert" className="clay-pill-crimson rounded-2xl px-4 py-3 text-xs font-semibold text-crimson">
          {error}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section data-gsap="card" className="glass-surface rounded-3xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-base font-bold text-ink">Profile</h2>
            {user.email_verified ? (
              <span className="clay-pill-mint inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-mint">
                <CheckCircle2 size={11} />
                Verified
              </span>
            ) : (
              <span className="clay-pill-amber inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-amber">
                Unverified
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleProfileSave(e)} className="mt-4 space-y-4">
            <div>
              <label htmlFor="profile-email" className="mb-1 block text-xs font-bold text-ink-soft">
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={user.email}
                className="input-well w-full px-3 py-2 text-xs text-ink-faint opacity-75"
              />
            </div>

            <div>
              <label htmlFor="profile-name" className="mb-1 block text-xs font-bold text-ink-soft">
                Display name
              </label>
              <div className="relative">
                <UserIcon size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input
                  id="profile-name"
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input-well w-full py-2 pl-9 pr-3 text-sm text-ink"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="clay-cobalt rounded-full px-4 py-2 text-xs font-semibold text-white"
            >
              {savingProfile ? "Saving…" : "Save profile"}
            </button>
          </form>

          {!user.email_verified && (
            <div className="mt-5 border-t border-ink/10 pt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <MailCheck size={14} className="text-cobalt" />
                  Verify your email
                </p>
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  className="text-[11px] font-semibold text-cobalt hover:underline"
                >
                  New token
                </button>
              </div>
              {devVerifyToken && (
                <p className="mt-1.5 rounded-lg bg-cobalt-50/70 px-2.5 py-1.5 font-mono text-[10px] text-cobalt-700 break-all">
                  Dev token: {devVerifyToken}
                </p>
              )}
              <form onSubmit={(e) => void handleVerify(e)} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  required
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Verification token"
                  className="input-well min-w-0 flex-1 px-3 py-1.5 font-mono text-xs text-ink"
                />
                <button
                  type="submit"
                  disabled={verifying}
                  className="clay-pill-mint rounded-full px-3 py-1.5 text-xs font-bold text-mint"
                >
                  {verifying ? "…" : "Verify"}
                </button>
              </form>
            </div>
          )}
        </section>

        <section data-gsap="card" className="glass-surface rounded-3xl p-6">
          <h2 className="flex items-center gap-2 font-headline text-base font-bold text-ink">
            <KeyRound size={16} className="text-cobalt" />
            Change password
          </h2>
          <form onSubmit={(e) => void handlePasswordChange(e)} className="mt-4 space-y-4">
            <div>
              <label htmlFor="pw-current" className="mb-1 block text-xs font-bold text-ink-soft">
                Current password
              </label>
              <div className="relative">
                <Lock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input
                  id="pw-current"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="input-well w-full py-2 pl-9 pr-3 text-sm text-ink"
                  autoComplete="current-password"
                />
              </div>
            </div>
            <div>
              <label htmlFor="pw-new" className="mb-1 block text-xs font-bold text-ink-soft">
                New password
              </label>
              <div className="relative">
                <Lock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input
                  id="pw-new"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="input-well w-full py-2 pl-9 pr-3 text-sm text-ink"
                  autoComplete="new-password"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={changingPassword}
              className="clay-cobalt rounded-full px-4 py-2 text-xs font-semibold text-white"
            >
              {changingPassword ? "Updating…" : "Update password"}
            </button>
          </form>
        </section>
      </div>

      <section data-gsap="card" className="glass-surface rounded-3xl border border-crimson/20 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-headline text-base font-bold text-crimson">
              <ShieldAlert size={17} />
              Delete account and all data
            </h2>
            <p className="mt-1 text-xs text-muted">
              Permanently deletes your profile, active sessions, and every saved brief. This cannot be undone.
            </p>
          </div>
          {!confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="clay-pill-crimson inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-crimson"
            >
              <Trash2 size={13} />
              Delete account
            </button>
          )}
        </div>

        {confirmDelete && (
          <form onSubmit={(e) => void handleDeleteAccount(e)} className="mt-4 flex flex-wrap items-center gap-3">
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirm your password to delete"
              className="input-well min-w-[220px] flex-1 px-3 py-2 text-xs text-ink"
              autoComplete="current-password"
            />
            <button
              type="submit"
              disabled={deleting}
              className="rounded-full bg-crimson px-4 py-2 text-xs font-bold text-white"
            >
              {deleting ? "Deleting…" : "Confirm permanent deletion"}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                setDeletePassword("");
              }}
              className="text-xs font-semibold text-ink-faint hover:text-ink"
            >
              Cancel
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
