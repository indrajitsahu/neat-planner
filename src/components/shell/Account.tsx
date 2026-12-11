"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Clock3, Cloud, CloudOff, Gift, HardDrive, LoaderCircle, LogIn, LogOut, PenLine, UserRound } from "lucide-react";
import { usePlanner } from "@/store";
import { displayName, setViewMode, signOut, useSync, wipeAccountData, type SyncStatus } from "@/lib/sync";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { NotificationsToggle } from "@/features/reminders/Reminders";
import { openInvite, useShellUI } from "@/features/friends/social";
import { LIMITS, sanitizeText, sanitizeUrl } from "@/lib/security";
import { formatUniversalTime, useUsageStore } from "@/lib/usage";
import { Field, Modal, PrimaryButton, Segmented, inputCls } from "@/components/ui";

const BADGE: Record<SyncStatus, { label: string; icon: typeof Cloud; title: string }> = {
  local: { label: "Local", icon: HardDrive, title: "Saved on this device. Sign in to sync." },
  syncing: { label: "Syncing...", icon: LoaderCircle, title: "Saving to your account" },
  synced: { label: "Synced", icon: Cloud, title: "All changes saved to your account" },
  offline: { label: "Offline", icon: CloudOff, title: "Saved on this device. Will sync when back online." },
};

export function SyncBadge() {
  const status = useSync((s) => s.status);
  const hasDraft = usePlanner((s) => Object.keys(s.drafts).length > 0);
  const b = BADGE[status];
  return (
    <span className="hidden items-center gap-2 px-1 text-xs text-ink-faint sm:flex">
      {hasDraft && (
        <span title="Unfinished input saved as a draft" className="flex items-center text-accent">
          <PenLine size={13} />
        </span>
      )}
      <span title={b.title} className={cn("flex items-center gap-1.5", status === "offline" && "text-danger")}>
        <b.icon size={13} className={cn(status === "syncing" && "animate-spin")} /> {b.label}
      </span>
    </span>
  );
}

export function AccountButton() {
  const user = useSync((s) => s.user);
  const enabled = useSync((s) => s.enabled);
  const authOpen = useShellUI((s) => s.signIn);
  const setAuthOpen = (signIn: boolean) => useShellUI.setState({ signIn });
  const [profileOpen, setProfileOpen] = useState(false);
  const [authError, setAuthError] = useState("");

  // The OAuth callback sends failures back as ?auth_error=...; show them in the sign-in modal
  useEffect(() => {
    const url = new URL(window.location.href);
    const err = url.searchParams.get("auth_error");
    if (!err) return;
    url.searchParams.delete("auth_error");
    window.history.replaceState(null, "", url);
    setAuthError(err);
    setAuthOpen(true);
  }, []);
  const avatar = user?.user_metadata?.avatar_url as string | undefined;

  return (
    <>
      {user ? (
        <button
          type="button"
          aria-label="Profile"
          onClick={() => setProfileOpen(true)}
          className="glass-strong grid size-9 place-items-center overflow-hidden rounded-full text-ink-soft hover:text-ink"
        >
          {avatar ? <img src={sanitizeUrl(avatar) || undefined} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : <UserRound size={17} />}
        </button>
      ) : (
        <>
          <button
            type="button"
            aria-label="Profile"
            onClick={() => setProfileOpen(true)}
            className="glass-strong hidden size-9 place-items-center rounded-full text-ink-soft hover:text-ink sm:grid"
          >
            <UserRound size={17} />
          </button>
          {enabled && (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-inverse px-3 text-[13px] font-semibold text-on-inverse"
            >
              <LogIn size={14} /> Sign in
            </button>
          )}
        </>
      )}
      <AuthModal
        open={authOpen}
        notice={authError}
        onClose={() => {
          setAuthOpen(false);
          setAuthError("");
        }}
      />
      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSignIn={() => {
          setProfileOpen(false);
          setAuthOpen(true);
        }}
      />
    </>
  );
}

const callbackUrl = (next?: string) =>
  `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;

type AuthView = "Sign in" | "Sign up" | "Reset";
const TITLES: Record<AuthView, string> = { "Sign in": "Welcome back", "Sign up": "Create your account", Reset: "Reset your password" };

function AuthModal({ open, notice, onClose }: { open: boolean; notice?: string; onClose: () => void }) {
  const [view, setView] = useState<AuthView>("Sign in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const sb = getSupabase();

  const run = async (fn: () => Promise<{ error: { message: string } | null }>, success?: string) => {
    setBusy(true);
    setMessage(null);
    const { error } = await fn();
    setBusy(false);
    if (error) setMessage({ text: error.message, error: true });
    else if (success) setMessage({ text: success });
    return !error;
  };
  const go = (v: AuthView) => {
    setView(v);
    setMessage(null);
  };

  if (!sb) return null;
  const shown = message ?? (notice ? { text: notice, error: true } : null);

  const google = () => run(() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callbackUrl() } }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (view === "Sign in") {
      if (await run(() => sb.auth.signInWithPassword({ email, password }))) onClose();
    } else if (view === "Sign up") {
      await run(
        () => sb.auth.signUp({ email, password, options: { emailRedirectTo: callbackUrl() } }),
        "Check your inbox to confirm your email, then sign in.",
      );
    } else {
      await run(
        () => sb.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl("/reset-password") }),
        `If an account exists for ${email}, a reset link is on its way. Open it on this device to choose a new password.`,
      );
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={TITLES[view]} width="max-w-sm">
      <div className="space-y-4">
        {view === "Reset" ? (
          <p className="text-sm text-ink-soft">Enter the email you signed up with and we will send you a link to set a new password.</p>
        ) : (
          <>
            <Segmented value={view} options={["Sign in", "Sign up"] as const} onChange={go} />
            <button
              type="button"
              onClick={google}
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-glass-strong text-sm font-semibold transition hover:bg-track disabled:opacity-60"
            >
              <GoogleMark /> Continue with Google
            </button>
            <div className="flex items-center gap-3 text-xs text-ink-faint">
              <span className="h-px flex-1 bg-line" /> or use email <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={submit} className="space-y-3">
          <Field label="Email">
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </Field>
          {view !== "Reset" && (
            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-xs font-medium text-ink-soft">
                Password
                {view === "Sign in" && (
                  <button type="button" onClick={() => go("Reset")} className="font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline">
                    Forgot password?
                  </button>
                )}
              </span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={view === "Sign in" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCls}
              />
            </label>
          )}
          <PrimaryButton type="submit" disabled={busy}>
            {busy ? "Please wait..." : view === "Reset" ? "Send reset link" : view}
          </PrimaryButton>
        </form>
        {shown && <p className={cn("text-sm", shown.error ? "text-danger" : "text-sage")}>{shown.text}</p>}
        {view === "Reset" ? (
          <button type="button" onClick={() => go("Sign in")} className="block w-full text-center text-xs font-medium text-ink-soft hover:text-ink">
            Back to sign in
          </button>
        ) : (
          <p className="text-center text-xs text-ink-faint">No account needed - you can keep using the planner as a guest.</p>
        )}
      </div>
    </Modal>
  );
}

function ProfileModal({ open, onClose, onSignIn }: { open: boolean; onClose: () => void; onSignIn: () => void }) {
  const [tab, setTab] = useState<"Profile" | "Data">("Profile");
  return (
    <Modal open={open} onClose={onClose} title="Account" width="max-w-md">
      <div className="space-y-4">
        <Segmented value={tab} options={["Profile", "Data"] as const} onChange={setTab} />
        {tab === "Profile" ? <ProfileTab onSignIn={onSignIn} onClose={onClose} /> : <DataTab />}
      </div>
    </Modal>
  );
}

function ProfileTab({ onSignIn, onClose }: { onSignIn: () => void; onClose: () => void }) {
  const user = useSync((s) => s.user);
  const status = useSync((s) => s.status);
  const enabled = useSync((s) => s.enabled);
  const [saved, setSaved] = useState("");

  if (!user)
    return (
      <div className="space-y-3 text-sm text-ink-soft">
        <p>You are using Neat Planner as a guest. Everything is saved in this browser only.</p>
        <NotificationsToggle />
        <InviteRow onOpen={onClose} />
        {enabled && (
          <PrimaryButton onClick={onSignIn}>
            <span className="flex items-center justify-center gap-2">
              <LogIn size={15} /> Sign in to sync across devices
            </span>
          </PrimaryButton>
        )}
      </div>
    );

  const avatar = user.user_metadata?.avatar_url as string | undefined;
  return (
    <form
      key={user.id}
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const display_name = sanitizeText(String(new FormData(e.currentTarget).get("name")), LIMITS.name).trim();
        const { error } = await getSupabase()!.auth.updateUser({ data: { display_name } });
        setSaved(error ? error.message : "Saved");
      }}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-track text-ink-soft">
          {avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : <UserRound size={24} />}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{displayName(user)}</p>
          <p className="flex items-center gap-1.5 text-xs text-ink-soft">
            {(() => {
              const B = BADGE[status];
              return (
                <>
                  <B.icon size={12} className={cn(status === "syncing" && "animate-spin")} /> {B.label}
                </>
              );
            })()}
          </p>
          <UsageLine />
        </div>
      </div>
      <Field label="Display name">
        <input name="name" defaultValue={displayName(user)} className={inputCls} />
      </Field>
      <Field label="Email">
        <input value={user.email ?? ""} readOnly className={cn(inputCls, "text-ink-soft")} />
      </Field>
      <NotificationsToggle />
      <InviteRow onOpen={onClose} />
      <div className="flex items-center gap-2 pt-1">
        <button type="submit" className="h-10 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse">
          Save
        </button>
        {saved && <span className="text-xs text-ink-soft">{saved}</span>}
        <button
          type="button"
          onClick={async () => {
            await signOut();
            onClose();
          }}
          className="ml-auto flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-danger hover:bg-danger/10"
        >
          <LogOut size={15} /> Log out
        </button>
      </div>
    </form>
  );
}

const VIEW_OPTIONS = [
  { value: "mine", label: "My Data" },
  { value: "demo", label: "Demo Data" },
  { value: "blank", label: "Blank" },
] as const;

function DataTab() {
  const user = useSync((s) => s.user);
  const viewMode = useSync((s) => s.viewMode);
  const clearAll = usePlanner((s) => s.clearAllData);
  const loadDemo = usePlanner((s) => s.loadDemoData);
  const [done, setDone] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  if (!user)
    return (
      <div className="space-y-3 text-sm">
        <p className="text-ink-soft">As a guest your planner lives in this browser. Start blank to try the app empty, or bring the demo back.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => (clearAll(), setDone("Demo data cleared."))}
            className="h-11 rounded-xl border border-line px-3 font-semibold transition hover:bg-track"
          >
            Clear Demo Data (Start Blank)
          </button>
          <button type="button" onClick={() => (loadDemo(), setDone("Demo data restored."))} className="h-11 rounded-xl bg-inverse px-3 font-semibold text-on-inverse">
            Restore Demo Data
          </button>
        </div>
        {done && <p className="text-xs text-sage">{done}</p>}
      </div>
    );

  return (
    <div className="space-y-5 text-sm">
      <section className="space-y-2">
        <h3 className="font-semibold">View mode</h3>
        <p className="text-xs text-ink-soft">Preview the demo or an empty planner. Your saved data is untouched and sync is paused until you return to My Data.</p>
        <Segmented value={VIEW_OPTIONS.find((o) => o.value === viewMode)!.label} options={VIEW_OPTIONS.map((o) => o.label)} onChange={(l) => setViewMode(VIEW_OPTIONS.find((o) => o.label === l)!.value)} />
      </section>

      <section className="space-y-2 rounded-2xl border border-danger/40 p-3">
        <h3 className="font-semibold text-danger">Danger zone</h3>
        <p className="text-xs text-ink-soft">Permanently deletes everything in your planner, in the cloud and on this device.</p>
        {!confirming ? (
          <button type="button" onClick={() => setConfirming(true)} className="h-10 w-full rounded-xl border border-danger/40 px-3 font-semibold text-danger transition hover:bg-danger/10">
            Clear All Data (Start Fresh)
          </button>
        ) : (
          <div className="space-y-2">
            <label className="block text-xs text-ink-soft">
              Type <b className="text-danger">DANGER</b> to confirm
              <input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus aria-label="Type DANGER to confirm" className={cn(inputCls, "mt-1.5")} />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => (setConfirming(false), setTyped(""))} className="h-10 flex-1 rounded-xl border border-line font-medium hover:bg-track">
                Cancel
              </button>
              <button
                type="button"
                disabled={typed !== "DANGER" || busy}
                onClick={async () => {
                  setBusy(true);
                  const ok = await wipeAccountData();
                  setBusy(false);
                  setConfirming(false);
                  setTyped("");
                  setToast(ok ? "All planner data deleted. You're starting fresh." : "Cleared on this device. It will sync when you're back online.");
                }}
                className="h-10 flex-1 rounded-xl bg-danger font-semibold text-white transition disabled:opacity-40"
              >
                {busy ? "Deleting..." : "Confirm Permanent Delete"}
              </button>
            </div>
          </div>
        )}
      </section>

      {toast && (
        <div role="status" className="fixed right-3 top-3 z-[90] w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-canvas p-4 text-sm shadow-[var(--glass-shadow)] sm:right-6 sm:top-5">
          {toast}
        </div>
      )}
    </div>
  );
}

// Shown across the app while a signed-in user previews demo or blank data
export function ViewModeBanner() {
  const viewMode = useSync((s) => s.viewMode);
  if (viewMode === "mine") return null;
  return (
    <div className="mx-auto mt-3 flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-center text-xs">
      <span>
        Viewing {viewMode === "demo" ? "Demo Data" : "a Blank planner"} <span className="text-ink-soft">(sync paused)</span>
      </span>
      <button type="button" onClick={() => setViewMode("mine")} className="font-semibold underline underline-offset-2">
        Return to My Data
      </button>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function InviteRow({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        onOpen();
        openInvite();
      }}
      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-track/50 px-3 py-2.5 text-left transition hover:bg-track"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
        <Gift size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">Invite friends</span>
        <span className="block text-xs text-ink-soft">Share your link and see who joined</span>
      </span>
      <ChevronRight size={16} className="text-ink-faint" />
    </button>
  );
}

// Same live value as the Leaderboard: both read the one usage store
function UsageLine() {
  const { isHydrated, liveTotalSeconds, profileCode } = useUsageStore();
  return (
    <>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
        <Clock3 size={12} /> Time on Neat Planner:{" "}
        {isHydrated ? (
          <span className="tabular-nums">{formatUniversalTime(liveTotalSeconds)}</span>
        ) : (
          <span aria-label="Loading your time" className="inline-block h-3 w-14 animate-pulse rounded-full bg-track" />
        )}
      </p>
      {profileCode && (
        <span className="mt-1 inline-block rounded-full bg-track px-2 py-0.5 font-mono text-[10px] tracking-wide text-ink-faint">ID: {profileCode}</span>
      )}
    </>
  );
}
