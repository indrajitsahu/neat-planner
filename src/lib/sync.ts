"use client";

import { create } from "zustand";
import type { User } from "@supabase/supabase-js";
import { STORAGE_KEY, emptyData, usePlanner } from "@/store";
import { getSupabase } from "./supabase/client";
import { createSeed } from "./seed";
import { todayISO } from "./date";
import { isTabLocked } from "./tabLock";
import { flushUsageNow } from "./usage";

// localStorage is always the live cache. When signed in, the cache is mirrored to
// public.planner_state (one row per user). Guest data is never uploaded to an account.
const OWNER_KEY = "neat-owner"; // user id the cache belongs to, "" for guest
const LOCAL_AT_KEY = "neat-local-at"; // ms of the last local change
const PREVIEW_KEY = "neat-preview"; // set while the cache holds demo/blank preview data, not the user's own
const TABLE = "planner_state";
const DEBOUNCE = 1500;
const MAX_PAYLOAD = 4 * 1024 * 1024;

export type SyncStatus = "local" | "syncing" | "synced" | "offline";
// "demo" and "blank" are temporary previews: cloud writes stay paused until back on "mine"
export type ViewMode = "mine" | "demo" | "blank";

export const useSync = create<{ user: User | null; status: SyncStatus; enabled: boolean; viewMode: ViewMode }>(() => ({
  user: null,
  status: "local",
  enabled: false,
  viewMode: "mine",
}));

let applyingRemote = false;
let activeUserId: string | null = null;
let loaded = false; // this user's own data is in the store, so it is safe to upload
let hydratedForUserId: string | null = null; // whose cloud data the store was loaded from
let timer: number | undefined;
let pending = false;
let realSnapshot: string | null = null; // the user's data, kept while previewing

const readCache = () => localStorage.getItem(STORAGE_KEY);
const localAt = () => Number(localStorage.getItem(LOCAL_AT_KEY) || 0);
const canWrite = () =>
  Boolean(activeUserId && loaded && hydratedForUserId === activeUserId && useSync.getState().viewMode === "mine" && !isTabLocked());

// Change the store without it counting as a local edit
async function quietly(fn: () => void | Promise<unknown>) {
  applyingRemote = true;
  try {
    await fn();
  } finally {
    applyingRemote = false;
  }
}

// Light/dark mode and colour theme belong to the person at the screen, not to the data being loaded
const appearance = () => {
  const { theme, palette, language } = usePlanner.getState().settings;
  return { theme, palette, language };
};
const keepAppearance = (look: ReturnType<typeof appearance>) =>
  usePlanner.setState((s) => ({ settings: { ...s.settings, ...look } }));

const applySnapshot = (raw: string) =>
  quietly(async () => {
    const look = appearance();
    // Sections missing from the saved data start empty instead of keeping what was in memory (guest samples)
    usePlanner.setState({ ...emptyData() });
    localStorage.setItem(STORAGE_KEY, raw);
    await usePlanner.persist.rehydrate();
    keepAppearance(look);
  });

async function upload() {
  const sb = getSupabase();
  const userId = activeUserId;
  window.clearTimeout(timer);
  if (!sb || !userId || !canWrite()) return;
  pending = false;
  if (!navigator.onLine) {
    pending = true;
    return useSync.setState({ status: "offline" });
  }
  const raw = readCache() ?? "{}";
  // The session must still belong to the user this data was loaded for, or the write is dropped
  const { data: session } = await sb.auth.getSession();
  if (session.session?.user.id !== hydratedForUserId || activeUserId !== userId) return;
  if (raw.length > MAX_PAYLOAD) {
    pending = true;
    console.warn("Planner data is over 4 MB and was not synced. Remove some images or attachments.");
    return useSync.setState({ status: "offline" });
  }
  useSync.setState({ status: "syncing" });
  const { error } = await sb.from(TABLE).upsert({
    user_id: userId,
    data: JSON.parse(raw),
    updated_at: new Date(localAt() || Date.now()).toISOString(),
  });
  if (activeUserId !== userId) return;
  if (error) pending = true;
  useSync.setState({ status: error ? "offline" : "synced" });
}

const fetchRow = (userId: string) => getSupabase()!.from(TABLE).select("data, updated_at").eq("user_id", userId).maybeSingle();

async function signedIn(user: User) {
  useSync.setState({ user });
  if (activeUserId === user.id) return;
  // A different account: nothing queued for the previous one may be written
  window.clearTimeout(timer);
  pending = false;
  activeUserId = user.id;
  loaded = false;
  hydratedForUserId = null;
  useSync.setState({ status: "syncing", viewMode: "mine" });
  await loadUser(user.id);
  clearLeakedSamples(user.id);
}

// Signed in on My Data: no sample item may stay. Removing them counts as an edit, so the cloud copy is cleaned too.
function clearLeakedSamples(userId: string | null) {
  if (!userId || activeUserId !== userId || !loaded || useSync.getState().viewMode !== "mine") return;
  usePlanner.getState().removeDemoItems();
}

async function loadUser(userId: string) {
  const owner = localStorage.getItem(OWNER_KEY) ?? "";
  const { data: row, error } = await fetchRow(userId);
  if (activeUserId !== userId) return;

  if (owner !== userId) {
    // Guest or another account's data is on screen: replace it before anything can sync
    if (error) {
      await quietly(() => usePlanner.getState().clearAllData());
      return useSync.setState({ status: "offline" });
    }
    localStorage.setItem(OWNER_KEY, userId);
    loaded = true;
    hydratedForUserId = userId;
    if (row) {
      await applySnapshot(JSON.stringify(row.data));
      localStorage.setItem(LOCAL_AT_KEY, String(Date.parse(row.updated_at)));
      return useSync.setState({ status: "synced" });
    }
    // Brand-new account: start with an empty planner
    await quietly(() => usePlanner.getState().clearAllData());
    localStorage.setItem(LOCAL_AT_KEY, String(Date.now()));
    return upload();
  }

  // A reload mid-preview leaves preview data in the cache: only the cloud copy may replace it
  if (localStorage.getItem(PREVIEW_KEY)) {
    if (error) return useSync.setState({ status: "offline" });
    localStorage.removeItem(PREVIEW_KEY);
    loaded = true;
    hydratedForUserId = userId;
    if (row) {
      await applySnapshot(JSON.stringify(row.data));
      localStorage.setItem(LOCAL_AT_KEY, String(Date.parse(row.updated_at)));
    } else await quietly(() => usePlanner.getState().clearAllData());
    return useSync.setState({ status: "synced" });
  }

  // The cache is already this user's: the newer side wins
  loaded = true;
    hydratedForUserId = userId;
  if (error) {
    pending = true;
    return useSync.setState({ status: "offline" });
  }
  if (row && Date.parse(row.updated_at) >= localAt()) {
    await applySnapshot(JSON.stringify(row.data));
    localStorage.setItem(LOCAL_AT_KEY, String(Date.parse(row.updated_at)));
    return useSync.setState({ status: "synced" });
  }
  return upload();
}

// Leaving an account wipes every trace of its data and reloads into fresh guest demo data
function signedOut() {
  const hadUser = Boolean(localStorage.getItem(OWNER_KEY));
  window.clearTimeout(timer);
  activeUserId = null;
  loaded = false;
  hydratedForUserId = null;
  pending = false;
  realSnapshot = null;
  useSync.setState({ user: null, status: "local", viewMode: "mine" });
  if (!hadUser) return;
  for (const k of [OWNER_KEY, LOCAL_AT_KEY, PREVIEW_KEY]) localStorage.removeItem(k);
  // Replace memory too: any write before the reload would otherwise save the old data again
  const look = appearance();
  usePlanner.setState({ ...createSeed(todayISO()) });
  keepAppearance(look);
  window.location.href = "/";
}

// Call once on the client after the planner store is initialised.
export function initSync() {
  const sb = getSupabase();
  useSync.setState({ enabled: Boolean(sb) });

  const unsubStore = usePlanner.subscribe((s, prev) => {
    if (applyingRemote || !s.hydrated || !prev.hydrated) return;
    const changed = (Object.keys(s) as (keyof typeof s)[]).some(
      (k) => k !== "selectedDate" && k !== "hydrated" && typeof s[k] !== "function" && s[k] !== prev[k],
    );
    if (!changed || (activeUserId && !canWrite())) return;
    localStorage.setItem(LOCAL_AT_KEY, String(Date.now()));
    if (!activeUserId) return;
    pending = true;
    useSync.setState({ status: navigator.onLine ? "syncing" : "offline" });
    window.clearTimeout(timer);
    timer = window.setTimeout(upload, DEBOUNCE);
  });

  if (!sb) return unsubStore;

  // Supabase warns against awaiting its own calls inside this callback, so defer the work
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => (session?.user ? signedIn(session.user) : signedOut()), 0);
  });
  // Confirm the cookie session with the server on load (covers returning from the OAuth callback)
  sb.auth.getUser().then(({ data: u }) => u.user && signedIn(u.user));
  const onOnline = () => {
    if (activeUserId && !loaded) loadUser(activeUserId);
    else if (pending) upload();
  };
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", () => activeUserId && useSync.setState({ status: "offline" }));

  return () => {
    unsubStore();
    data.subscription.unsubscribe();
    window.removeEventListener("online", onOnline);
  };
}

// Saves queued edits now (tab handover)
export function flushPendingSync() {
  if (pending) upload();
}
// Drops queued edits without saving (another tab switched account)
export function cancelPendingSync() {
  window.clearTimeout(timer);
  pending = false;
}

export async function signOut() {
  // Bank the session time and the last edits before the auth token is cleared
  await flushUsageNow();
  if (pending) await upload();
  window.clearTimeout(timer);
  await getSupabase()?.auth.signOut();
}

// Preview demo or blank data while signed in. Real data is saved first and restored on return.
export async function setViewMode(mode: ViewMode) {
  const current = useSync.getState().viewMode;
  if (mode === current || !activeUserId) return;
  if (current === "mine") {
    if (pending) await upload();
    window.clearTimeout(timer);
    realSnapshot = readCache();
  }
  localStorage.setItem(PREVIEW_KEY, "1");
  useSync.setState({ viewMode: mode });
  if (mode === "demo") return quietly(() => usePlanner.getState().loadDemoData());
  if (mode === "blank") return quietly(() => usePlanner.getState().clearAllData());

  // Back to the user's own data: the cloud copy if reachable, else what was on screen before
  localStorage.removeItem(PREVIEW_KEY);
  const { data: row } = await fetchRow(activeUserId);
  const raw = row ? JSON.stringify(row.data) : realSnapshot;
  realSnapshot = null;
  if (raw) await applySnapshot(raw);
  useSync.setState({ status: row ? "synced" : "offline" });
  clearLeakedSamples(activeUserId);
}

// Danger zone: replace the user's saved planner (cloud and cache) with an empty one
export async function wipeAccountData() {
  realSnapshot = null;
  localStorage.removeItem(PREVIEW_KEY);
  useSync.setState({ viewMode: "mine" });
  await quietly(() => usePlanner.getState().clearAllData());
  localStorage.setItem(LOCAL_AT_KEY, String(Date.now()));
  await upload();
  return useSync.getState().status === "synced";
}

export const displayName = (user: User | null) =>
  (user?.user_metadata?.display_name as string | undefined) ||
  (user?.user_metadata?.full_name as string | undefined) ||
  user?.email?.split("@")[0] ||
  "";
