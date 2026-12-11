"use client";

import { create } from "zustand";
import { getSupabase } from "./supabase/client";
import { displayName, useSync } from "./sync";
import { useTabLock } from "./tabLock";

// get_global_leaderboard never returns emails; get_friends_leaderboard always does
export type Ranked = { rank: number; display_name: string; email?: string; avatar_url: string | null; total_seconds: number; is_me: boolean };
export type FriendRanked = Ranked & { email: string };

// The one live timer. Everything that shows time on Neat Planner reads liveTotalSeconds from here.
type Usage = {
  serverTotalSeconds: number;
  unsavedSeconds: number;
  liveTotalSeconds: number;
  profileCode: string | null;
  globalRank: number | null;
  totalUsers: number | null;
  friendsRank: number | null;
  totalFriends: number | null;
  global: Ranked[] | null;
  friends: FriendRanked[] | null;
  updatedAt: number | null; // when the leaderboard snapshot was fetched
  isHydrated: boolean; // the saved lifetime total has arrived; nothing ticks before this
  idle: boolean; // set by the inactivity guard; ticking pauses
  error: string;
};

const EMPTY = {
  serverTotalSeconds: 0,
  unsavedSeconds: 0,
  liveTotalSeconds: 0,
  profileCode: null,
  globalRank: null,
  totalUsers: null,
  friendsRank: null,
  totalFriends: null,
  global: null,
  friends: null,
  updatedAt: null,
  isHydrated: false,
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

// Lists come back in order; ranks are their positions (1, 2, 3...), even when times tie
// RPCs may answer with a number, a JSON object, or a table (array of rows)
const firstRow = (data: unknown) => (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | number | string | null | undefined;
function totalOf(data: unknown): number | null {
  const row = firstRow(data);
  const v = row !== null && typeof row === "object" ? row.total_seconds ?? row.record_usage_heartbeat : row;
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : n;
}
const asRows = <T extends Ranked>(data: unknown): T[] =>
  (Array.isArray(data) ? data : data ? [data] : []).map((r: T, i) => ({ ...r, rank: i + 1, total_seconds: Number(r.total_seconds) || 0 }));

let accessToken: string | null = null;
let flushing: Promise<void> | null = null;
let trackedUserId: string | null = null; // survives tracker remounts, so a remount never resets the store

const heartbeatArgs = (seconds: number) => {
  const user = useSync.getState().user;
  return { p_seconds: seconds, p_display_name: displayName(user), p_avatar_url: (user?.user_metadata?.avatar_url as string | undefined) ?? null };
};

// Banks unsaved seconds. Seconds the server refused (cooldown) or a failed call stay unsaved for the next try.
export function flushUsageNow(): Promise<void> {
  const sb = getSupabase();
  if (!sb || !useSync.getState().user || !get().isHydrated) return Promise.resolve();
  if (flushing) return flushing;
  const sending = get().unsavedSeconds;
  if (sending < 1) return Promise.resolve();
  const before = get().serverTotalSeconds;
  set({ unsavedSeconds: 0 });
  flushing = (async () => {
    const { data, error } = await sb.rpc("record_usage_heartbeat", heartbeatArgs(sending));
    if (error) {
      console.error("Saving active time failed", error);
      set((s) => ({ unsavedSeconds: s.unsavedSeconds + sending }));
      return;
    }
    const total = totalOf(data);
    if (total === null) return setServerTotal(before + sending);
    if (total <= before) set((s) => ({ unsavedSeconds: s.unsavedSeconds + sending }));
    setServerTotal(total);
  })().finally(() => (flushing = null));
  return flushing;
}

// pagehide: the page is going away, so use a keepalive request that outlives it
function flushOnUnload() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secs = get().unsavedSeconds;
  if (!url || !key || !accessToken || !get().isHydrated || secs < 1) return;
  set({ unsavedSeconds: 0 });
  fetch(`${url}/rest/v1/rpc/record_usage_heartbeat`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: key, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(heartbeatArgs(secs)),
  }).catch(() => {});
}

async function rpc(name: string): Promise<unknown> {
  const { data, error } = await getSupabase()!.rpc(name);
  if (error) throw new Error(error.message);
  return data;
}

// Ranks and both lists. The lists stay cached, so switching Global and Friends never blanks anything.
export async function refreshUsage() {
  const userId = useSync.getState().user?.id;
  if (!userId || !getSupabase()) return;
  try {
    const [stats, global, friends] = await Promise.all([
      rpc("get_my_usage_stats").then(firstRow),
      rpc("get_global_leaderboard").then((d) => asRows<Ranked>(d)),
      rpc("get_friends_leaderboard").then((d) => asRows<FriendRanked>(d)),
    ]);
    if (useSync.getState().user?.id !== userId) return;
    const me = stats && typeof stats === "object" ? stats : null;
    const total = totalOf(me);
    if (total !== null && get().isHydrated) setServerTotal(total);
    set({
      globalRank: global.find((r) => r.is_me)?.rank ?? (me ? Number(me.global_rank) || null : get().globalRank),
      totalUsers: me ? Number(me.total_users) || null : get().totalUsers,
      friendsRank: friends.find((r) => r.is_me)?.rank ?? null,
      totalFriends: friends.length,
      global,
      friends,
      updatedAt: Date.now(),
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

// Load the banked lifetime total before anything ticks. Until it arrives the timer shows a placeholder.
let retry: number | undefined;
async function hydrate(userId: string) {
  window.clearTimeout(retry);
  const sb = getSupabase()!;
  let total: number | null = null;
  let profile: Record<string, unknown> | null = null;
  const lifetime = await sb.rpc("get_my_lifetime_profile");
  if (!lifetime.error) {
    const row = firstRow(lifetime.data);
    profile = row && typeof row === "object" ? row : null;
    total = totalOf(profile);
  } else {
    // Databases without get_my_lifetime_profile yet
    const stats = await sb.rpc("get_my_usage_stats");
    if (!stats.error) {
      const row = firstRow(stats.data);
      profile = row && typeof row === "object" ? row : null;
      total = totalOf(profile) ?? 0;
    } else console.error("Loading lifetime time failed", lifetime.error, stats.error);
  }
  if (useSync.getState().user?.id !== userId) return;
  if (total === null) {
    set({ error: lifetime.error?.message ?? "Could not load your time" });
    retry = window.setTimeout(() => hydrate(userId), 15_000);
    return;
  }
  set({
    serverTotalSeconds: total,
    unsavedSeconds: 0,
    liveTotalSeconds: total,
    profileCode: typeof profile?.profile_code === "string" ? profile.profile_code : null,
    globalRank: Number(profile?.global_rank) || null,
    totalUsers: Number(profile?.total_users) || null,
    isHydrated: true,
    error: "",
  });
  refreshUsage();
}

const counting = () =>
  get().isHydrated && !get().idle && !useTabLock.getState().locked && document.visibilityState === "visible";

// Mounted once (AppShell). Returns a cleanup for the effect that starts it.
export function startUsageTracker(): () => void {
  const sb = getSupabase();
  if (!sb) return () => {};

  // Reset only when the account changes or signs out; a remount for the same user keeps everything
  const onUser = () => {
    const id = useSync.getState().user?.id ?? null;
    if (id === trackedUserId) return;
    trackedUserId = id;
    window.clearTimeout(retry);
    set({ ...EMPTY });
    if (id) hydrate(id);
  };
  onUser();
  const unsubUser = useSync.subscribe(onUser);
  const { data: auth } = sb.auth.onAuthStateChange((_e, session) => (accessToken = session?.access_token ?? null));

  const tick = window.setInterval(() => {
    if (!counting()) return;
    set((s) => ({ unsavedSeconds: s.unsavedSeconds + 1, liveTotalSeconds: s.liveTotalSeconds + 1 }));
  }, 1000);
  const autosave = window.setInterval(() => counting() && flushUsageNow(), 30_000);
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
