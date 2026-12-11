"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { usePlanner } from "@/store";
import { getSupabase } from "@/lib/supabase/client";
import { displayName, useSync } from "@/lib/sync";
import type { DirectMessage, DmAttachment, TravelFriend, Trip, TripMessage, TripPlan } from "@/lib/types";
import { uid } from "@/lib/utils";
import { LIMITS, sanitizeText } from "@/lib/security";
import { refreshUsage } from "@/lib/usage";

const clean = <T extends { text?: string }>(b: T): T => (b.text === undefined ? b : { ...b, text: sanitizeText(b.text, LIMITS.message) });

// Shared trips live in public.travel_trips (one row per trip: { trip, plans } as jsonb),
// members in public.travel_members (by email) and chat in public.travel_messages.
// Private trips stay in the user's own planner data like every other tab.

export type TripBundle = { trip: Trip; plans: TripPlan[]; cloud: boolean };

type CloudState = {
  trips: { trip: Trip; plans: TripPlan[] }[];
  members: Record<string, string[]>; // trip id -> invited emails
  messages: Record<string, TripMessage[]>;
  friends: TravelFriend[];
  dms: DirectMessage[];
  crew: Record<string, CrewProfile[]>; // trip id -> owner and members with their profile names and photos
};

export type CrewProfile = { email: string; display_name: string | null; avatar_url: string | null; is_owner: boolean };

export const useTravelCloud = create<CloudState>(() => ({ trips: [], members: {}, messages: {}, friends: [], dms: [], crew: {} }));

// Optimistic messages carry a temporary id until the saved row replaces them
const tempId = () => `tmp-${uid()}`;

const sb = () => (useSync.getState().user ? getSupabase() : null);
const me = () => useSync.getState().user;

type TripRow = { id: string; owner_id: string; data: { trip: Trip; plans: TripPlan[] } };
type MessageRow = { id: string; trip_id: string; author_id: string; author_name: string; body: unknown; created_at: string };

// Message bodies are jsonb in schema.sql but plain text in some databases: read both shapes,
// and send a plain text message as a string so either column type stores it as written
type Body = Pick<TripMessage, "text" | "proposal">;
function readBody(raw: unknown): Body {
  if (typeof raw === "string") {
    if (raw.startsWith("{")) {
      try {
        const o = JSON.parse(raw) as Body;
        if (o && typeof o === "object") return { text: o.text, proposal: o.proposal };
      } catch {
        // plain text that happens to start with {
      }
    }
    return { text: raw };
  }
  const o = (raw ?? {}) as Body;
  return { text: o.text, proposal: o.proposal };
}
const writeBody = (b: Body) => (b.proposal ? { text: b.text, proposal: b.proposal } : (b.text ?? "").trim());

const toMessage = (r: MessageRow): TripMessage => ({
  id: r.id,
  tripId: r.trip_id,
  authorId: r.author_id,
  authorName: r.author_name,
  ...readBody(r.body),
  at: new Date(r.created_at).getTime(),
});

// No owner filter: row-level security (can_access_trip) returns trips I own and trips I was added to
export async function loadSharedTrips() {
  const client = sb();
  if (!client) return useTravelCloud.setState({ trips: [], members: {} });
  const [trips, members] = await Promise.all([client.from("travel_trips").select("id, owner_id, data"), client.from("travel_members").select("trip_id, email")]);
  if (trips.error || members.error) return console.error("Loading shared trips failed", trips.error ?? members.error);
  const byTrip: Record<string, string[]> = {};
  for (const m of members.data as { trip_id: string; email: string }[]) (byTrip[m.trip_id] ??= []).push(m.email.trim().toLowerCase());
  useTravelCloud.setState({
    trips: (trips.data as TripRow[]).map((r) => ({ trip: { ...r.data.trip, id: r.id, ownerId: r.owner_id }, plans: r.data.plans ?? [] })),
    members: byTrip,
  });
}

// Names and photos of everyone on a shared trip; without the SQL function the crew falls back to emails
export async function loadCrew(tripId: string) {
  const client = sb();
  if (!client) return;
  const { data, error } = await client.rpc("get_trip_crew", { p_trip_id: tripId });
  if (error) return console.warn("get_trip_crew failed", error.message);
  useTravelCloud.setState((s) => ({ crew: { ...s.crew, [tripId]: (data ?? []) as CrewProfile[] } }));
}

async function saveShared(trip: Trip, plans: TripPlan[]) {
  useTravelCloud.setState((s) => ({ trips: s.trips.map((b) => (b.trip.id === trip.id ? { trip, plans } : b)) }));
  await sb()?.from("travel_trips").update({ data: { trip, plans }, updated_at: new Date().toISOString() }).eq("id", trip.id);
}

// One API for both kinds of trip, so the UI never cares where a trip lives
export function tripActions(b: TripBundle) {
  const local = usePlanner.getState();
  return {
    updateTrip: (patch: Partial<Trip>) =>
      b.cloud ? saveShared({ ...b.trip, ...patch }, b.plans) : local.upsertTrip({ ...b.trip, ...patch }),
    savePlan: (plan: TripPlan) =>
      b.cloud
        ? saveShared(b.trip, b.plans.some((p) => p.id === plan.id) ? b.plans.map((p) => (p.id === plan.id ? plan : p)) : [...b.plans, plan])
        : local.upsertPlan(plan),
    deletePlan: (id: string) => (b.cloud ? saveShared(b.trip, b.plans.filter((p) => p.id !== id)) : local.deletePlan(id)),
    send: async (raw: Pick<TripMessage, "text" | "proposal">) => {
      const body = clean(raw);
      if (!b.cloud) return local.addTripMessage({ id: uid(), tripId: b.trip.id, authorId: "me", authorName: "You", at: Date.now(), ...body });
      const user = me();
      if (!user) return;
      const temp = tempId();
      const authorName = displayName(user) || "Traveller";
      addMessage({ id: temp, tripId: b.trip.id, authorId: user.id, authorName, at: Date.now(), ...body });
      const { data, error } = await sb()!
        .from("travel_messages")
        .insert({ trip_id: b.trip.id, author_id: user.id, author_name: authorName, body: writeBody(body) })
        .select("*")
        .single();
      if (error) {
        console.error("Sending trip message failed", error);
        dropMessage(b.trip.id, temp);
        throw new Error(error.message);
      }
      reconcileMessage(temp, toMessage(data as MessageRow));
    },
    // Permanently removes every message in this trip's group chat
    deleteChat: async () => {
      if (!b.cloud) return local.clearTripMessages(b.trip.id);
      const { error } = await sb()!.rpc("delete_trip_chat_messages", { p_trip_id: b.trip.id });
      if (error) {
        console.error("Deleting trip chat failed", error);
        throw new Error(error.message);
      }
      useTravelCloud.setState((s) => ({ messages: { ...s.messages, [b.trip.id]: [] } }));
    },
    updateMessage: async (m: TripMessage, patch: Partial<TripMessage>) => {
      if (!b.cloud) return local.updateTripMessage(m.id, patch);
      const next = { ...m, ...patch };
      useTravelCloud.setState((s) => ({ messages: { ...s.messages, [m.tripId]: (s.messages[m.tripId] ?? []).map((x) => (x.id === m.id ? next : x)) } }));
      await sb()?.from("travel_messages").update({ body: writeBody(next) }).eq("id", m.id);
    },
  };
}

function addMessage(m: TripMessage) {
  useTravelCloud.setState((s) => {
    const list = s.messages[m.tripId] ?? [];
    if (list.some((x) => x.id === m.id)) return s;
    return { messages: { ...s.messages, [m.tripId]: [...list, m] } };
  });
}

function dropMessage(tripId: string, id: string) {
  useTravelCloud.setState((s) => ({ messages: { ...s.messages, [tripId]: (s.messages[tripId] ?? []).filter((x) => x.id !== id) } }));
}

// The saved row takes the optimistic one's place; if live delivery already added it, the temp copy just goes
function reconcileMessage(temp: string, real: TripMessage) {
  useTravelCloud.setState((s) => {
    const list = s.messages[real.tripId] ?? [];
    const next = list.some((x) => x.id === real.id) ? list.filter((x) => x.id !== temp) : list.map((x) => (x.id === temp ? real : x));
    return { messages: { ...s.messages, [real.tripId]: next.some((x) => x.id === real.id) ? next : [...next, real] } };
  });
}

// Moves a private trip to the cloud (first share) and invites one email
export async function shareTrip(b: TripBundle, email: string) {
  const client = sb();
  const user = me();
  if (!client || !user) throw new Error("Sign in to share trips");
  let id = b.trip.id;
  if (!b.cloud) {
    // Fresh id so sample or copied trips never collide with someone else's row
    id = uid();
    const trip = { ...b.trip, id, ownerId: user.id, ownerName: displayName(user) || "Owner", ownerEmail: user.email?.trim().toLowerCase() };
    const plans = b.plans.map((p) => ({ ...p, tripId: id }));
    const { error } = await client.from("travel_trips").insert({ id, owner_id: user.id, data: { trip, plans } });
    if (error) throw error;
    usePlanner.getState().deleteTrip(b.trip.id);
  }
  // Crew added by email while the trip was private become members too
  const emails = new Set([email, ...b.trip.members.map((m) => m.email ?? "")].map((e) => sanitizeText(e, LIMITS.email).trim().toLowerCase()).filter((e) => e && e !== user.email?.toLowerCase()));
  for (const e of emails) {
    const { error } = await client.from("travel_members").insert({ trip_id: id, email: e });
    if (error && error.code !== "23505") throw new Error(error.message); // already a member is fine
  }
  await loadSharedTrips();
  loadCrew(id);
  return id;
}

// Adds someone to the trip crew by email. Signed in, that makes them a member of the shared trip
// (it appears in their Travel tab) and a friend (the chat lands in their Friends inbox).
export async function addToCrew(b: TripBundle, raw: string, name?: string) {
  const email = sanitizeText(raw, LIMITS.email).trim().toLowerCase();
  if (!me()) {
    if (!b.trip.members.some((m) => m.email?.toLowerCase() === email))
      usePlanner.getState().upsertTrip({ ...b.trip, members: [...b.trip.members, { name: name || email.split("@")[0]!, email, color: "#0ea5e9" }] });
    return b.trip.id;
  }
  const id = await shareTrip(b, email);
  if (!useTravelCloud.getState().friends.some((f) => f.email === email)) inboxActions().addFriend({ email, nickname: name }).catch(() => undefined);
  return id;
}

export async function removeFromCrew(b: TripBundle, raw: string) {
  const email = raw.trim().toLowerCase();
  const members = b.trip.members.filter((m) => m.email?.toLowerCase() !== email);
  if (!b.cloud) return usePlanner.getState().upsertTrip({ ...b.trip, members });
  const { error } = await sb()!.from("travel_members").delete().eq("trip_id", b.trip.id).eq("email", email);
  if (error) throw new Error(error.message);
  if (members.length !== b.trip.members.length) await saveShared({ ...b.trip, members }, b.plans);
  await loadSharedTrips();
  loadCrew(b.trip.id);
}

// Live chat and plan edits for the open shared trip
export function useTripRealtime(tripId: string | undefined, cloud: boolean) {
  useEffect(() => {
    const client = sb();
    if (!client || !tripId || !cloud) return;
    let alive = true;
    loadCrew(tripId);
    client
      .from("travel_messages")
      .select("*")
      .eq("trip_id", tripId)
      .order("created_at")
      .then(({ data }) => {
        if (alive) useTravelCloud.setState((s) => ({ messages: { ...s.messages, [tripId]: ((data ?? []) as MessageRow[]).map(toMessage) } }));
      });
    const channel = client
      .channel(`trip-${tripId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "travel_messages", filter: `trip_id=eq.${tripId}` }, (p) =>
        addMessage(toMessage(p.new as MessageRow)),
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "travel_messages", filter: `trip_id=eq.${tripId}` }, (p) => {
        const m = toMessage(p.new as MessageRow);
        useTravelCloud.setState((s) => ({ messages: { ...s.messages, [tripId]: (s.messages[tripId] ?? []).map((x) => (x.id === m.id ? m : x)) } }));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "travel_trips", filter: `id=eq.${tripId}` }, (p) => {
        const r = p.new as TripRow;
        useTravelCloud.setState((s) => ({
          trips: s.trips.map((b) => (b.trip.id === r.id ? { trip: { ...r.data.trip, id: r.id, ownerId: r.owner_id }, plans: r.data.plans ?? [] } : b)),
        }));
      })
      .subscribe();
    return () => {
      alive = false;
      client.removeChannel(channel);
    };
  }, [tripId, cloud]);
}

// Friends and direct messages: public.travel_friends (my list) and public.travel_direct_messages,
// addressed by email so a message waits in the inbox until the friend signs in with that address
type DmRow = {
  id: string;
  sender_id: string;
  sender_email: string;
  sender_name: string;
  recipient_email: string;
  body: unknown;
  attachment: DmAttachment | null;
  created_at: string;
};

const toDm = (r: DmRow): DirectMessage => {
  const fromMe = r.sender_id === me()?.id;
  return { id: r.id, friendEmail: (fromMe ? r.recipient_email : r.sender_email).trim().toLowerCase(), fromMe, authorName: r.sender_name, ...readBody(r.body), attachment: r.attachment ?? undefined, at: new Date(r.created_at).getTime() };
};

function addDm(m: DirectMessage) {
  useTravelCloud.setState((s) => (s.dms.some((x) => x.id === m.id) ? s : { dms: [...s.dms, m] }));
}

function reconcileDm(temp: string, real: DirectMessage) {
  useTravelCloud.setState((s) => {
    const next = s.dms.some((x) => x.id === real.id) ? s.dms.filter((x) => x.id !== temp) : s.dms.map((x) => (x.id === temp ? real : x));
    return { dms: next.some((x) => x.id === real.id) ? next : [...next, real] };
  });
}

// A travel_friends row. Older databases use owner_id/email/nickname, newer ones user_id/friend_email/friend_name.
type FriendRow = {
  user_id?: string;
  owner_id?: string;
  user_email?: string | null;
  friend_email?: string;
  friend_name?: string | null;
  email?: string;
  nickname?: string | null;
};

// My own rows give the friend; rows where someone else added me give that person
function toFriend(r: FriendRow, myId: string): TravelFriend | null {
  const owner = r.user_id ?? r.owner_id;
  if (owner && owner !== myId) {
    const email = r.user_email?.trim().toLowerCase();
    return email ? { email } : null;
  }
  const email = (r.friend_email ?? r.email ?? "").trim().toLowerCase();
  const nickname = (r.friend_name ?? r.nickname)?.trim();
  return email ? { email, nickname: nickname || undefined } : null;
}

// Dedupe by email; a nickname I set wins over a bare entry
function mergeFriends(list: (TravelFriend | null)[]) {
  const byEmail = new Map<string, TravelFriend>();
  for (const f of list) if (f && (!byEmail.has(f.email) || f.nickname)) byEmail.set(f.email, { ...byEmail.get(f.email), ...f });
  return [...byEmail.values()];
}

// Never blanks what is on screen: no session yet, an error, or a reply for another account all leave state alone
export async function loadInbox() {
  const client = sb();
  const user = me();
  if (!client || !user) return;
  const started = Date.now();
  const [friends, dms] = await Promise.all([
    client.from("travel_friends").select("*"),
    client.from("travel_direct_messages").select("*").order("created_at"),
  ]);
  if (me()?.id !== user.id) return;
  if (friends.error) console.error("Loading friends failed", friends.error);
  else useTravelCloud.setState({ friends: mergeFriends((friends.data as FriendRow[]).map((r) => toFriend(r, user.id))) });
  if (dms.error) console.error("Loading messages failed", dms.error);
  else {
    const fetched = (dms.data as DmRow[]).map(toDm);
    const ids = new Set(fetched.map((m) => m.id));
    // Keep messages sent or received while this request was in flight, so a reload never drops them
    useTravelCloud.setState((s) => ({ dms: [...fetched, ...s.dms.filter((m) => !ids.has(m.id) && (m.id.startsWith("tmp-") || m.at >= started - 5000))] }));
  }
}

export function inboxActions() {
  const local = usePlanner.getState();
  const user = me();
  return {
    addFriend: async (raw: TravelFriend) => {
      const f = { ...raw, email: sanitizeText(raw.email, LIMITS.email).trim().toLowerCase(), nickname: raw.nickname && sanitizeText(raw.nickname, LIMITS.name) };
      if (!user) return local.addFriend(f);
      const { data, error } = await sb()!.rpc("add_friend_safe", { p_friend_email: f.email, p_friend_name: f.nickname?.trim() || null });
      if (error) {
        console.error("add_friend_safe failed", error);
        throw new Error(error.message);
      }
      // Use the persisted row when the function returns one, else what was typed
      const row = (Array.isArray(data) ? data[0] : data) as FriendRow | null;
      const saved = (row && typeof row === "object" && toFriend(row, user.id)) || f;
      useTravelCloud.setState((s) => ({ friends: mergeFriends([...s.friends, saved]) }));
      // Pull the saved list and the Friends Leaderboard so the new friend shows up straight away
      loadInbox();
      refreshUsage();
    },
    send: async (to: string, { attachment, ...raw }: Pick<DirectMessage, "text" | "proposal" | "attachment">) => {
      const body = clean(raw);
      const email = to.trim().toLowerCase();
      if (!user) return local.addDirectMessage({ id: uid(), friendEmail: email, fromMe: true, authorName: "You", at: Date.now(), ...body, attachment });
      const temp = tempId();
      const senderName = displayName(user) || "Traveler";
      addDm({ id: temp, friendEmail: email, fromMe: true, authorName: senderName, at: Date.now(), ...body, attachment });
      const { data, error } = await sb()!
        .from("travel_direct_messages")
        .insert({ sender_id: user.id, sender_email: (user.email ?? "").trim().toLowerCase(), sender_name: senderName, recipient_email: email, body: writeBody(body), attachment: attachment ?? null })
        .select("*")
        .single();
      if (error) {
        console.error("Sending message failed", error);
        useTravelCloud.setState((s) => ({ dms: s.dms.filter((m) => m.id !== temp) }));
        throw new Error(error.message);
      }
      reconcileDm(temp, toDm(data as DmRow));
    },
    // Permanently removes the whole conversation with this friend (both sides)
    deleteThread: async (to: string) => {
      const email = to.trim().toLowerCase();
      if (!user) return local.deleteDirectThread(email);
      const { error } = await sb()!.rpc("delete_direct_chat_thread", { p_friend_email: email });
      if (error) {
        console.error("Deleting chat failed", error);
        throw new Error(error.message);
      }
      useTravelCloud.setState((s) => ({ dms: s.dms.filter((m) => m.friendEmail !== email) }));
    },
    deleteMessage: async (id: string) => {
      if (!user) return local.deleteDirectMessage(id);
      const { error } = await sb()!.rpc("delete_single_direct_message", { p_message_id: id });
      if (error) {
        console.error("Deleting message failed", error);
        throw new Error(error.message);
      }
      useTravelCloud.setState((s) => ({ dms: s.dms.filter((m) => m.id !== id) }));
    },
    update: async (m: DirectMessage, patch: Partial<DirectMessage>) => {
      if (!user) return local.updateDirectMessage(m.id, patch);
      const next = { ...m, ...patch };
      useTravelCloud.setState((s) => ({ dms: s.dms.map((x) => (x.id === m.id ? next : x)) }));
      await sb()?.from("travel_direct_messages").update({ body: writeBody(next), attachment: next.attachment ?? null }).eq("id", m.id);
    },
  };
}

// New messages land live; row-level security only delivers rows sent by or to this user
export function useInboxRealtime(userId: string | undefined) {
  useEffect(() => {
    const client = sb();
    if (!client || !userId) return;
    const channel = client
      .channel(`inbox-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "travel_direct_messages" }, (p) => addDm(toDm(p.new as DmRow)))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "travel_direct_messages" }, (p) => {
        const m = toDm(p.new as DmRow);
        useTravelCloud.setState((s) => ({ dms: s.dms.map((x) => (x.id === m.id ? m : x)) }));
      })
      // Being added to (or removed from) a trip crew shows up without a reload
      .on("postgres_changes", { event: "*", schema: "public", table: "travel_members" }, () => loadSharedTrips())
      .subscribe((status) => {
        // Catch up on anything sent before the channel was ready
        if (status === "SUBSCRIBED") loadInbox();
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") console.warn("Live messages unavailable:", status);
      });
    return () => {
      client.removeChannel(channel);
    };
  }, [userId]);
}
