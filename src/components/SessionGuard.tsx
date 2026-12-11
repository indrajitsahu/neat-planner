"use client";

import { useEffect, useRef } from "react";
import { MonitorSmartphone } from "lucide-react";
import { useTabLock } from "@/lib/tabLock";
import { cancelPendingSync, flushPendingSync, useSync } from "@/lib/sync";
import { flushUsageNow } from "@/lib/usage";

type Msg =
  | { type: "HELLO" | "ACTIVE" | "TAKEOVER"; tabId: string }
  | { type: "AUTH"; tabId: string; userId: string | null };

const CHANNEL = "neat_planner_tab_lock";

// BroadcastChannel where available, otherwise localStorage "storage" events between tabs
function openChannel(onMsg: (m: Msg) => void) {
  if (typeof BroadcastChannel !== "undefined") {
    const bc = new BroadcastChannel(CHANNEL);
    bc.onmessage = (e) => onMsg(e.data as Msg);
    return { post: (m: Msg) => bc.postMessage(m), close: () => bc.close() };
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === CHANNEL && e.newValue) onMsg(JSON.parse(e.newValue).m as Msg);
  };
  window.addEventListener("storage", onStorage);
  return {
    post: (m: Msg) => localStorage.setItem(CHANNEL, JSON.stringify({ m, n: Math.random() })),
    close: () => window.removeEventListener("storage", onStorage),
  };
}

// One active Neat Planner tab per browser profile; other tabs show a lock screen until taken over
export function SessionGuard() {
  const locked = useTabLock((s) => s.locked);
  const channel = useRef<ReturnType<typeof openChannel> | null>(null);
  const tabId = useRef("");

  useEffect(() => {
    tabId.current = crypto.randomUUID();
    const id = tabId.current;
    let leader = false;
    const lock = () => {
      leader = false;
      useTabLock.setState({ locked: true });
    };
    const ch = openChannel((m) => {
      if (m.tabId === id) return;
      if (m.type === "HELLO" && leader) ch.post({ type: "ACTIVE", tabId: id });
      else if (m.type === "ACTIVE") {
        // Two tabs opened at the same moment: the higher id keeps the lead
        if (!leader || m.tabId > id) lock();
      } else if (m.type === "TAKEOVER" && leader) {
        // Save what this tab still holds before handing over
        flushPendingSync();
        flushUsageNow();
        lock();
      } else if (m.type === "AUTH" && m.userId !== (useSync.getState().user?.id ?? null)) {
        // Another tab signed in, out or switched account: drop this tab's in-memory data and follow it
        cancelPendingSync();
        window.location.reload();
      }
    });
    channel.current = ch;
    ch.post({ type: "HELLO", tabId: id });
    // No answer: this tab leads, and says so in case another tab started at the same moment
    const claim = window.setTimeout(() => {
      if (useTabLock.getState().locked) return;
      leader = true;
      ch.post({ type: "ACTIVE", tabId: id });
    }, 400);

    let lastUser = useSync.getState().user?.id ?? null;
    const unsub = useSync.subscribe((s) => {
      const userId = s.user?.id ?? null;
      if (userId === lastUser) return;
      lastUser = userId;
      if (leader) ch.post({ type: "AUTH", tabId: id, userId });
    });

    return () => {
      window.clearTimeout(claim);
      unsub();
      ch.close();
    };
  }, []);

  const takeOver = () => {
    channel.current?.post({ type: "TAKEOVER", tabId: tabId.current });
    // Reload so this tab starts from the data the other tab just saved
    window.setTimeout(() => window.location.reload(), 600);
  };

  if (!locked) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="tab-lock-title" className="fixed inset-0 z-[200] grid place-items-center bg-canvas/80 p-5 backdrop-blur-xl">
      <div className="glass-strong max-w-md rounded-[28px] p-7 text-center shadow-2xl">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-track text-ink">
          <MonitorSmartphone size={26} />
        </span>
        <h2 id="tab-lock-title" className="mt-4 text-xl font-semibold tracking-tight text-ink">
          Neat Planner is already open in another tab
        </h2>
        <p className="mt-2 text-sm text-ink-soft">
          To protect your data and keep your live timer accurate, only one active tab is allowed per browser.
        </p>
        <button type="button" autoFocus onClick={takeOver} className="mt-6 h-11 rounded-full bg-inverse px-6 text-sm font-semibold text-on-inverse hover:opacity-85">
          Use Neat Planner here
        </button>
      </div>
    </div>
  );
}
