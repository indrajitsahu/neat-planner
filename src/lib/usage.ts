"use client";

import { create } from "zustand";
import { getSupabase } from "./supabase/client";
import { displayName, useSync } from "./sync";
import { useTabLock } from "./tabLock";

export type Ranked = { rank: number; display_name: string; email?: string; avatar_url: string | null; total_seconds: number; is_me: boolean };

// The one live timer. Everything that shows time on Neat Planner reads liveTotalSeconds from here.
type Usage = {
  serverTotalSeconds: number;
  unsavedSeconds: number;
  liveTotalSeconds: number;
  globalRank: number | null;
  totalUsers: number | null;
  friendsRank: number | null;
  totalFriends: number | null;
  global: Ranked[] | null;
  friends: Ranked[] | null;
  isLoaded: boolean;
  idle: boolean; // set by the inactivity guard; ticking pauses
  error: string;
};

const EMPTY = {
  serverTotalSeconds: 0,
  unsavedSeconds: 0,
  liveTotalSeconds: 0,
  globalRank: null,
  totalUsers: null,
  friendsRank: null,
  totalFriends: null,
  global: null,
  friends: null,
  isLoaded: false,
  idle: false,
  error: "",
};

export const useUsageStore = create<Usage>(() => ({ ...EMPTY }));

const set = useUsageStore.setState;
const get = useUsageStore.getState;

// Never let a refetch or re-render pull the shown total backwards
function setServerTotal(total: number) {
  const { unsavedSeconds, liveTotalSeconds } = get();
  set({ serverTotalSeconds: total, liveTotalSeconds: Math.max(liveTotalSeconds, total + unsavedSeconds) });
}

let accessToken: string | null = null;
let flushing: Promise<void> | null = null;

const heartbeatArgs = (seconds: number) => {
  const user = useSync.getState().user;
  return { p_seconds: seconds, p_name: displayName(user), p_avatar: (user?.user_metadata?.avatar_url as string | undefined) ?? null };
};

// Banks unsaved seconds. The server answers with the new total; seconds it refused (cooldown) stay unsaved.
export function flushUsageNow(): Promise<void> {
  const sb = getSupabase();
  if (!sb || !useSync.getState().user || !get().isLoaded) return Promise.resolve();
  if (flushing) return flushing;
  const sending = get().unsavedSeconds;
  const before = get().serverTotalSeconds;
  set({ unsavedSeconds: 0 });
  flushing = (async () => {
    const { data, error } = await sb.rpc("record_usage_heartbeat", heartbeatArgs(sending));
    if (error || typeof data !== "number") {
      set((s) => ({ unsavedSeconds: s.unsavedSeconds + sending }));
      return;
    }
    const added = data - before;
    if (added <= 0 && sending > 0) set((s) => ({ unsavedSeconds: s.unsavedSeconds + sending }));
    setServerTotal(data);
  })().finally(() => (flushing = null));
  return flushing;
}

// pagehide: the page is going away, so use a keepalive request that outlives it
function flushOnUnload() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secs = get().unsavedSeconds;
  if (!url || !key || !accessToken || secs < 1) return;
  set({ unsavedSeconds: 0 });
  fetch(`${url}/rest/v1/rpc/record_usage_heartbeat`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: key, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(heartbeatArgs(secs)),
  }).catch(() => {});
}

const num = (rows: Ranked[]) => rows.map((r) => ({ ...r, rank: Number(r.rank), total_seconds: Number(r.total_seconds) }));

async function rpc<T>(name: string): Promise<T> {
  const { data, error } = await getSupabase()!.rpc(name);
  if (error) throw new Error(error.message);
  return data as T;
}

// Ranks and both lists. The lists stay cached, so switching Global and Friends never blanks anything.
export async function refreshUsage() {
  if (!useSync.getState().user || !getSupabase()) return;
  try {
    const [stats, global, friends] = await Promise.all([
      rpc<{ total_seconds: number; global_rank: number; total_users: number }[]>("get_my_usage_stats"),
      rpc<Ranked[]>("get_global_leaderboard").then(num),
      rpc<Ranked[]>("get_friends_leaderboard").then(num),
    ]);
    const me = stats[0];
    if (me) setServerTotal(Number(me.total_seconds));
    set({
      globalRank: me ? Number(me.global_rank) : null,
      totalUsers: me ? Number(me.total_users) : null,
      friendsRank: friends.find((r) => r.is_me)?.rank ?? null,
      totalFriends: friends.length,
      global,
      friends,
      error: "",
    });
  } catch (e) {
    set({ error: (e as Error).message });
  }
}

export async function refreshUsageNow() {
  await flushUsageNow();
  await refreshUsage();
}

// Resume from the banked total: a zero-second heartbeat returns it and marks this moment as last seen
async function start() {
  const { data, error } = await getSupabase()!.rpc("record_usage_heartbeat", heartbeatArgs(0));
  if (!useSync.getState().user) return;
  if (!error && typeof data === "number") setServerTotal(data);
  set({ isLoaded: true, error: error ? error.message : "" });
  refreshUsage();
}

const counting = () =>
  get().isLoaded && !get().idle && !useTabLock.getState().locked && document.visibilityState === "visible";

// Mounted once (AppShell). Returns a cleanup for the effect that starts it.
export function startUsageTracker(): () => void {
  const sb = getSupabase();
  if (!sb) return () => {};
  let userId: string | null = null;

  const onUser = () => {
    const user = useSync.getState().user;
    if ((user?.id ?? null) === userId) return;
    userId = user?.id ?? null;
    set({ ...EMPTY });
    if (user) start();
  };
  onUser();
  const unsubUser = useSync.subscribe(onUser);
  const { data: auth } = sb.auth.onAuthStateChange((_e, session) => (accessToken = session?.access_token ?? null));

  const tick = window.setInterval(() => {
    if (!counting()) return;
    set((s) => ({ unsavedSeconds: s.unsavedSeconds + 1, liveTotalSeconds: s.liveTotalSeconds + 1 }));
  }, 1000);
  const autosave = window.setInterval(() => get().unsavedSeconds > 0 && flushUsageNow(), 60_000);
  const onVis = () => document.visibilityState === "hidden" && flushUsageNow();
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("pagehide", flushOnUnload);

  return () => {
    unsubUser();
    auth.subscription.unsubscribe();
    window.clearInterval(tick);
    window.clearInterval(autosave);
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pagehide", flushOnUnload);
  };
}

// 42s, 14m 22s, 2h 30m 05s, 3d 4h 12m 08s, 2w 3d ..., 1mo 2w ..., 1y 2mo 1w 4d 6h 15m 02s
const UNITS: [string, number][] = [["y", 31_536_000], ["mo", 2_592_000], ["w", 604_800], ["d", 86_400], ["h", 3_600], ["m", 60], ["s", 1]];
export function formatUniversalTime(totalSeconds: number) {
  let rest = Math.max(0, Math.floor(totalSeconds));
  const parts: string[] = [];
  for (const [u, n] of UNITS) {
    const v = Math.floor(rest / n);
    rest -= v * n;
    if (!v && !parts.length && u !== "s") continue;
    parts.push(`${parts.length && (u === "m" || u === "s") ? String(v).padStart(2, "0") : v}${u}`);
  }
  return parts.join(" ");
}
