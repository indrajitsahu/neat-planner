"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CircleCheck, KeyRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { Field, PrimaryButton, inputCls } from "@/components/ui";

// Reached from the reset email: /auth/callback exchanges the link's code for a session, then lands here
export function ResetPassword() {
  const router = useRouter();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    getSupabase()
      ?.auth.getUser()
      .then(({ data }) => setHasSession(Boolean(data.user)));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    setError("");
    const { error } = await getSupabase()!.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setDone(true);
    window.setTimeout(() => router.push("/"), 1800);
  };

  return (
    <div className="grid min-h-[60vh] place-items-center py-6">
      <div className="glass w-full max-w-sm rounded-[28px] p-6">
        <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-track text-ink-soft">
          <KeyRound size={20} />
        </span>
        <h1 className="text-xl font-semibold tracking-tight">Choose a new password</h1>

        {hasSession === false ? (
          <p className="mt-2 text-sm text-ink-soft">
            This reset link has expired or was already used. Open Sign in, choose &quot;Forgot password?&quot; and request a new one.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <Field label="New password">
              <input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Confirm new password">
              <input type="password" required minLength={6} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} />
            </Field>
            {error && <p className="text-sm text-danger">{error}</p>}
            <PrimaryButton type="submit" disabled={busy || done || hasSession === null}>
              {busy ? "Saving..." : "Update password"}
            </PrimaryButton>
          </form>
        )}
      </div>

      <AnimatePresence>
        {done && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed right-3 top-3 z-[60] flex w-[min(22rem,calc(100vw-1.5rem))] items-center gap-3 rounded-2xl border border-line bg-canvas p-4 text-sm shadow-[var(--glass-shadow)] sm:right-6 sm:top-5"
          >
            <CircleCheck size={18} className="shrink-0 text-sage" />
            <span>
              <span className="block font-semibold">Password updated</span>
              <span className="text-ink-soft">Taking you back to your planner...</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
