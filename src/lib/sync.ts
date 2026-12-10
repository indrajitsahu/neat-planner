"use client";

import { create } from "zustand";
import type { User } from "@supabase/supabase-js";
import { STORAGE_KEY, usePlanner } from "@/store";
import { createSeed } from "./seed";
import { todayISO } from "./date";
import { getSupabase } from "./supabase/client";

// localStorage is always the live cache. When signed in, the cache is mirrored to
// public.planner_state (one row per user). These keys track whose data is cached.
const OWNER_KEY = "neat-owner"; // user id the cache belongs to, "" for guest
const GUEST_KEY = "neat-guest"; // guest data stashed while a user is signed in
const LOCAL_AT_KEY = "neat-local-at"; // ms of the last local change
const TABLE = "planner_state";
const DEBOUNCE = 1500;

export type SyncStatus = "local" | "syncing" | "synced" | "offline";

export const useSync = create<{ user: User | null; status: SyncStatus; enabled: boolean }>(() => ({
  user: null,
  status: "local",
  enabled: false,
}));

let applyingRemote = false;
let activeUserId: string | null = null;
let timer: number | undefined;
let pending = false;

const readCache = () => localStorage.getItem(STORAGE_KEY);
const localAt = () => Number(localStorage.getItem(LOCAL_AT_KEY) || 0);

// Replace the in-memory store with a saved snapshot ({state, version}) without counting it as a local edit
async function applySnapshot(raw: string | null) {
  applyingRemote = true;
  try {
    if (raw) {
      localStorage.setItem(STORAGE_KEY, raw);
      await usePlanner.persist.rehydrate();
    } else {
      usePlanner.setState({ ...createSeed(todayISO()) });
    }
  } finally {
    applyingRemote = false;
  }
}

async function upload() {
  const sb = getSupabase();
  const userId = activeUserId;
  if (!sb || !userId) return;
  window.clearTimeout(timer);
  pending = false;
  if (!navigator.onLine) {
    pending = true;
    return useSync.setState({ status: "offline" });
  }
  useSync.setState({ status: "syncing" });
  const { error } = await sb.from(TABLE).upsert({
    user_id: userId,
    data: JSON.parse(readCache() ?? "{}"),
    updated_at: new Date(localAt() || Date.now()).toISOString(),
  });
  if (activeUserId !== userId) return;
  if (error) {
    pending = true;
    useSync.setState({ status: "offline" });
  } else {
    useSync.setState({ status: "synced" });
  }
}

async function signedIn(user: User) {
  const sb = getSupabase()!;
  useSync.setState({ user });
  if (activeUserId === user.id) return;
  activeUserId = user.id;
  useSync.setState({ status: "syncing" });

  const owner = localStorage.getItem(OWNER_KEY) ?? "";
  const { data: row, error } = await sb.from(TABLE).select("data, updated_at").eq("user_id", user.id).maybeSingle();
  if (activeUserId !== user.id) return;
  if (error) {
    // Table missing or network down: keep working locally and retry on reconnect
    pending = owner === user.id;
    return useSync.setState({ status: "offline" });
  }

  if (owner !== user.id) {
    if (owner === "") localStorage.setItem(GUEST_KEY, readCache() ?? "");
    // Cache held another account's data: never carry it over
    else await applySnapshot(localStorage.getItem(GUEST_KEY) || null);
    localStorage.setItem(OWNER_KEY, user.id);
    if (row) {
      await applySnapshot(JSON.stringify(row.data));
      localStorage.setItem(LOCAL_AT_KEY, String(Date.parse(row.updated_at)));
      return useSync.setState({ status: "synced" });
    }
    // First sign-in: the current local planner becomes this account's data
    return upload();
  }

  // Cache already belongs to this user: newer side wins
  if (row && Date.parse(row.updated_at) >= localAt()) {
    await applySnapshot(JSON.stringify(row.data));
    localStorage.setItem(LOCAL_AT_KEY, String(Date.parse(row.updated_at)));
    return useSync.setState({ status: "synced" });
  }
  return upload();
}

async function signedOut() {
  useSync.setState({ user: null, status: "local" });
  activeUserId = null;
  window.clearTimeout(timer);
  pending = false;
  if (localStorage.getItem(OWNER_KEY)) {
    await applySnapshot(localStorage.getItem(GUEST_KEY) || null);
    localStorage.setItem(OWNER_KEY, "");
    localStorage.removeItem(GUEST_KEY);
  }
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
    if (!changed) return;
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
  const onOnline = () => pending && upload();
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", () => activeUserId && useSync.setState({ status: "offline" }));

  return () => {
    unsubStore();
    data.subscription.unsubscribe();
    window.removeEventListener("online", onOnline);
  };
}

export async function signOut() {
  if (pending) await upload();
  await getSupabase()?.auth.signOut();
}

export const displayName = (user: User | null) =>
  (user?.user_metadata?.display_name as string | undefined) ||
  (user?.user_metadata?.full_name as string | undefined) ||
  user?.email?.split("@")[0] ||
  "";
