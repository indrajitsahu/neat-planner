"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Hourglass } from "lucide-react";
import { signOut, useSync } from "@/lib/sync";
import { flushUsageNow, useUsageStore } from "@/lib/usage";
import { isTabLocked } from "@/lib/tabLock";
import { flash } from "./Flash";

const WARN_AT = 6 * 60_000;
const LOGOUT_AT = 7 * 60_000;
const NOTICE_KEY = "neat-idle-signout";
const EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "pointerdown", "wheel"] as const;

// Signed-in users who do nothing for 7 minutes are signed out, after a 60-second warning
export function IdleGuard() {
  const user = useSync((s) => s.user);
  const [left, setLeft] = useState<number | null>(null);

  // The notice is shown after the sign-out reload
  useEffect(() => {
    if (!sessionStorage.getItem(NOTICE_KEY)) return;
    sessionStorage.removeItem(NOTICE_KEY);
    flash("Signed out due to inactivity");
  }, []);

  useEffect(() => {
    if (!user) return;
    let last = Date.now();
    let warned = false;
    let leaving = false;
    // Listeners only store a timestamp, so they cost next to nothing even at full event rate
    const onActivity = () => {
      last = Date.now();
      if (warned) {
        warned = false;
        setLeft(null);
        useUsageStore.setState({ idle: false });
      }
    };
    for (const e of EVENTS) window.addEventListener(e, onActivity, { passive: true, capture: true });

    const id = window.setInterval(async () => {
      if (leaving || isTabLocked()) return (last = Date.now());
      const idleFor = Date.now() - last;
      if (idleFor >= LOGOUT_AT) {
        leaving = true;
        setLeft(0);
        await flushUsageNow();
        sessionStorage.setItem(NOTICE_KEY, "1");
        await signOut();
      } else if (idleFor >= WARN_AT) {
        if (!warned) useUsageStore.setState({ idle: true });
        warned = true;
        setLeft(Math.ceil((LOGOUT_AT - idleFor) / 1000));
      }
    }, 1000);

    return () => {
      for (const e of EVENTS) window.removeEventListener(e, onActivity, { capture: true });
      window.clearInterval(id);
      useUsageStore.setState({ idle: false });
      setLeft(null);
    };
  }, [user]);

  return (
    <AnimatePresence>
      {left !== null && (
        <motion.div
          role="alert"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          className="glass-strong fixed left-1/2 top-4 z-[150] flex w-[min(460px,calc(100vw-24px))] -translate-x-1/2 items-center gap-3 rounded-2xl p-3 pl-4 shadow-2xl"
        >
          <Hourglass size={18} className="shrink-0 text-accent" />
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-semibold">Inactive for 6 minutes</span>
            <span className="block text-ink-soft">
              Logging out in <span className="tabular-nums">{left}s</span>
            </span>
          </p>
          <button type="button" className="h-9 shrink-0 rounded-full bg-inverse px-4 text-[13px] font-semibold text-on-inverse hover:opacity-85">
            Stay logged in
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
