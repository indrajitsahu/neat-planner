"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { getSupabase } from "@/lib/supabase/client";
import { displayName, useSync } from "@/lib/sync";
import { startUsageTracker } from "@/lib/usage";

// Open the invite modal or the sign-in dialog from anywhere
export const useShellUI = create<{ invite: boolean; signIn: boolean; board: boolean; chatWith: string | null; chatName?: string }>(() => ({
  invite: false,
  signIn: false,
  board: false,
  chatWith: null, // a chat another tab asked the Friends tab to open
}));
export const openBoard = () => useShellUI.setState({ board: true });
export const openInvite = () => useShellUI.setState({ invite: true });
export const openSignIn = () => useShellUI.setState({ signIn: true, invite: false });

const REF_KEY = "neat_planner_ref_code";
const validCode = (c: string | null) => (c && /^[A-Z0-9]{6,12}$/i.test(c) ? c.toUpperCase() : null);

function storedRef() {
  const cookie = document.cookie.split("; ").find((c) => c.startsWith(`${REF_KEY}=`));
  return validCode(localStorage.getItem(REF_KEY)) ?? validCode(cookie ? decodeURIComponent(cookie.split("=")[1]!) : null);
}
function clearRef() {
  localStorage.removeItem(REF_KEY);
  document.cookie = `${REF_KEY}=; max-age=0; path=/`;
}

// ?ref=CODE is kept in storage and a 7-day cookie so it survives the OAuth round trip,
// then claimed once the visitor is signed in
export function useReferralCapture() {
  const user = useSync((s) => s.user);
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = validCode(url.searchParams.get("ref"));
    if (!url.searchParams.has("ref")) return;
    if (code) {
      localStorage.setItem(REF_KEY, code);
      document.cookie = `${REF_KEY}=${code}; max-age=${7 * 86400}; path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    }
    url.searchParams.delete("ref");
    window.history.replaceState(null, "", url);
  }, []);
  useEffect(() => {
    const sb = getSupabase();
    const code = user && sb ? storedRef() : null;
    if (!code) return;
    clearRef();
    sb!.rpc("claim_referral", { p_code: code, p_referred_name: displayName(user) }).then(() => {});
  }, [user]);
}

// The live timer and the referral claim, mounted once for the whole app
export function UsageTracker() {
  useEffect(() => startUsageTracker(), []);
  useReferralCapture();
  return null;
}

export type { Ranked } from "@/lib/usage";
export type Referral = { referred_name: string; referred_email: string; avatar_url: string | null; created_at?: string; joined_at?: string; createdAt?: string };

export async function rpc<T>(name: string): Promise<T> {
  const { data, error } = await getSupabase()!.rpc(name);
  if (error) throw new Error(error.message);
  return data as T;
}
