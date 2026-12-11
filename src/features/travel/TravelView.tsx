"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CalendarDays, Clock, Compass, Expand, Loader2, MapPin, Pencil, Plane, Plus, Search, Send, Sparkles, Star, Trash2, X } from "lucide-react";
import { usePlanner } from "@/store";
import { addDays, fmt, formatTime, nowTime, todayISO } from "@/lib/date";
import type { ISODate, Trip, TripMember } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import { Card, Field, Modal, PrimaryButton, QuickChips, inputCls } from "@/components/ui";
import { Select } from "@/components/Select";
import { displayName, useSync } from "@/lib/sync";
import { useTranslation } from "@/i18n";
import { Cover } from "./Cover";
import { removeFromCrew, tripActions, useTravelCloud, useTripRealtime, type TripBundle } from "./cloud";
import { CrewStack } from "./CrewStack";
import { handleTravelPrompt } from "./ai";
import { searchPlaces, type Place } from "./places";
import { Schedule } from "./Schedule";
import { CrewChat } from "./Chat";
import { CoverPicker, PlaceField, PlanModal, TripMap, rangeLabel, type PlanDraft } from "./shared";

const CREW_COLORS = ["#f97316", "#0ea5e9", "#a855f7", "#22c55e", "#ec4899", "#eab308"];

function useBundles(): TripBundle[] {
  const trips = usePlanner((s) => s.trips);
  const plans = usePlanner((s) => s.tripPlans);
  const cloud = useTravelCloud((s) => s.trips);
  return useMemo(
    () => [
      ...trips.map((trip) => ({ trip, plans: plans.filter((p) => p.tripId === trip.id), cloud: false })),
      ...cloud.map((b) => ({ ...b, cloud: true })),
    ],
    [trips, plans, cloud],
  );
}

export function TravelView() {
  const bundles = useBundles();
  const activeId = usePlanner((s) => s.settings.activeTripId);
  const setSetting = usePlanner((s) => s.setSetting);
  const loadSamples = usePlanner((s) => s.loadSampleTrips);
  const [toast, setToast] = useState<string | null>(null);
  const [tripModal, setTripModal] = useState<Trip | "new" | null>(null);

  // Guests always open on a workspace (samples come back when empty). Signed-in accounts never get samples.
  const signedIn = useSync((s) => !!s.user);
  const hydrated = usePlanner((s) => s.hydrated);
  useEffect(() => {
    if (hydrated && !signedIn && !bundles.length) loadSamples();
  }, [hydrated, signedIn, bundles.length, loadSamples]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const today = todayISO();
  const fallback = [...bundles].sort((a, b) => Number(a.trip.end < today) - Number(b.trip.end < today) || a.trip.start.localeCompare(b.trip.start))[0];
  const active = bundles.find((b) => b.trip.id === activeId) ?? fallback;
  const select = (id: string) => setSetting({ activeTripId: id });

  return (
    <div className="space-y-4">
      {!active && signedIn && (
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-sky/15 text-sky">
            <Plane size={26} />
          </span>
          <p className="text-lg font-semibold">No trips yet</p>
          <p className="max-w-sm text-sm text-ink-soft">Create your first trip to plan days, pin places on the map and chat with your travel crew.</p>
          <button type="button" onClick={() => setTripModal("new")} className="flex h-10 items-center gap-1.5 rounded-full bg-inverse px-5 text-sm font-semibold text-on-inverse">
            <Plus size={15} /> Create your first trip
          </button>
        </Card>
      )}
      {active && <ActiveTrip bundle={active} bundles={bundles} onSelect={select} onNewTrip={() => setTripModal("new")} onEditTrip={() => setTripModal(active.trip)} onToast={setToast} />}

      <TripModal
        value={tripModal}
        onClose={() => setTripModal(null)}
        onSave={(trip) => {
          const existing = bundles.find((b) => b.trip.id === trip.id);
          if (existing) tripActions(existing).updateTrip(trip);
          else {
            usePlanner.getState().upsertTrip(trip);
            select(trip.id);
          }
          setTripModal(null);
        }}
        onDelete={(trip) => {
          usePlanner.getState().deleteTrip(trip.id);
          setTripModal(null);
        }}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            className="fixed inset-x-0 bottom-24 z-[60] mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-full bg-inverse px-4 py-2.5 text-sm font-medium text-on-inverse shadow-2xl"
          >
            <Sparkles size={15} className="shrink-0 text-accent" /> {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ActiveTrip({
  bundle,
  bundles,
  onSelect,
  onNewTrip,
  onEditTrip,
  onToast,
}: {
  bundle: TripBundle;
  bundles: TripBundle[];
  onSelect: (id: string) => void;
  onNewTrip: () => void;
  onEditTrip: () => void;
  onToast: (t: string) => void;
}) {
  const { trip, plans } = bundle;
  const act = tripActions(bundle);
  const localMessages = usePlanner((s) => s.tripMessages);
  const cloudMessages = useTravelCloud((s) => s.messages[trip.id]);
  const invited = useTravelCloud((s) => s.members[trip.id]) ?? [];
  const messages = bundle.cloud ? (cloudMessages ?? []) : localMessages.filter((m) => m.tripId === trip.id);
  const [plan, setPlan] = useState<PlanDraft | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  useTripRealtime(trip.id, bundle.cloud);

  const members: TripMember[] = useMemo(() => {
    const list: TripMember[] = [];
    if (bundle.cloud && trip.ownerName) list.push({ name: trip.ownerName, color: CREW_COLORS[0]! });
    // On a shared trip "You" in the saved crew means the owner, who is already listed by name
    for (const m of trip.members) if (!(bundle.cloud && m.name === "You") && !list.some((x) => x.name === m.name)) list.push(m);
    invited.forEach((email, i) => {
      const name = email.split("@")[0]!;
      if (!list.some((x) => x.email === email || x.name === name)) list.push({ name, email, color: CREW_COLORS[(i + 1) % CREW_COLORS.length]! });
    });
    return list;
  }, [bundle.cloud, trip.ownerName, trip.members, invited]);

  // The hero's crew: owner first (me on my own trips, even solo), then everyone else, one entry per email
  const user = useSync((s) => s.user);
  const profiles = useTravelCloud((s) => s.crew[trip.id]);
  const crew: TripMember[] = useMemo(() => {
    const myEmail = user?.email?.trim().toLowerCase();
    const list: TripMember[] = [];
    const add = (m: Omit<TripMember, "color"> & { color?: string }) => {
      const email = m.email?.trim().toLowerCase();
      const key = email || m.name.toLowerCase();
      if (list.some((x) => (x.email || x.name.toLowerCase()) === key)) return;
      list.push({ ...m, email, you: !!email && email === myEmail, color: m.color ?? CREW_COLORS[list.length % CREW_COLORS.length]! });
    };
    const prefix = (e: string) => e.split("@")[0]!;
    const mine = !bundle.cloud || trip.ownerId === user?.id;
    if (mine) add({ name: user ? displayName(user) || "You" : "You", email: myEmail, avatar: user?.user_metadata?.avatar_url as string | undefined, owner: true, color: CREW_COLORS[0] });
    else {
      const o = profiles?.find((p) => p.is_owner);
      add({ name: o?.display_name || trip.ownerName || "Owner", email: o?.email ?? trip.ownerEmail, avatar: o?.avatar_url ?? undefined, owner: true, color: CREW_COLORS[0] });
    }
    for (const p of profiles ?? []) if (!p.is_owner) add({ name: p.display_name || prefix(p.email), email: p.email, avatar: p.avatar_url ?? undefined });
    for (const m of trip.members) if (m.name !== "You") add(m);
    for (const e of invited) add({ name: prefix(e), email: e });
    return list;
  }, [bundle.cloud, trip.ownerId, trip.ownerName, trip.ownerEmail, trip.members, invited, profiles, user]);
  const isOwner = !bundle.cloud || trip.ownerId === user?.id;

  const today = todayISO();
  const anchor = trip.start > today ? trip.start : trip.end < today ? trip.start : today;

  return (
    <>
      {/* Two outer panels; inner rows are 380px and 520px on desktop so both panels end flush */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3 rounded-3xl border border-line bg-glass p-3">
          <Hero bundle={bundle} bundles={bundles} crew={crew} isOwner={isOwner} onSelect={onSelect} onNewTrip={onNewTrip} onEditTrip={onEditTrip} onExpand={() => setMapOpen(true)} />
          <Schedule
            plans={plans}
            members={members}
            anchor={anchor}
            onAdd={(date) => setPlan({ date })}
            onEdit={(p) => setPlan(p)}
            onDelete={(p) => {
              act.deletePlan(p.id);
              onToast(`Removed "${p.title}"`);
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-3 rounded-3xl border border-line bg-glass p-3">
          <GreetingCard
            onPrompt={async (text, date, time) => {
              const res = await handleTravelPrompt({ text, date, time, trip });
              await act.savePlan({ id: uid(), tripId: trip.id, ...res.plan });
              onToast(res.message);
            }}
          />
          <CrewChat bundle={bundle} members={members} messages={messages} invited={invited} onToast={onToast} onShared={onSelect} />
        </div>
      </div>

      <PlanModal
        draft={plan}
        onClose={() => setPlan(null)}
        onSave={(p) => {
          act.savePlan({ ...p, id: p.id ?? uid(), tripId: trip.id });
          setPlan(null);
          onToast(p.id ? "Plan updated" : `"${p.title}" added to the schedule`);
        }}
      />
      <MapModal
        open={mapOpen}
        bundle={bundle}
        onClose={() => setMapOpen(false)}
        onDestination={(place) => {
          act.updateTrip({ lat: place.lat, lng: place.lng, destination: place.name });
          onToast(`Destination set to ${place.name}`);
        }}
        onStop={(place) => {
          setMapOpen(false);
          setPlan({ date: anchor, location: place.name, lat: place.lat, lng: place.lng, title: "" });
        }}
      />
    </>
  );
}

function Hero({
  bundle,
  bundles,
  crew,
  isOwner,
  onSelect,
  onNewTrip,
  onEditTrip,
  onExpand,
}: {
  bundle: TripBundle;
  bundles: TripBundle[];
  crew: TripMember[];
  isOwner: boolean;
  onSelect: (id: string) => void;
  onNewTrip: () => void;
  onEditTrip: () => void;
  onExpand: () => void;
}) {
  const { t } = useTranslation();
  const { trip, plans } = bundle;
  const today = todayISO();
  const countdown = trip.start > today ? Math.round((new Date(trip.start).getTime() - new Date(today).getTime()) / 86_400_000) : null;
  const pins = [
    ...(trip.lat !== undefined ? [{ id: trip.id, lat: trip.lat, lng: trip.lng!, label: trip.destination, main: true }] : []),
    ...plans.filter((p) => p.lat !== undefined).map((p) => ({ id: p.id, lat: p.lat!, lng: p.lng!, label: p.title })),
  ];

  return (
    <section className="relative isolate h-[400px] shrink-0 overflow-hidden rounded-[22px] shadow-xl lg:h-[380px]">
      <motion.div key={trip.cover} initial={{ scale: 1.06, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.7 }} className="absolute inset-0 -z-10">
        <Cover value={trip.cover} />
      </motion.div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/35 via-transparent to-black/10" />

      <div className="flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <Select
            value={trip.id}
            onChange={onSelect}
            ariaLabel="Switch trip"
            options={bundles.map((b) => ({ value: b.trip.id, label: b.trip.title, hint: b.cloud ? "Shared" : rangeLabel(b.trip.start, b.trip.end) }))}
            className="max-w-[190px] !bg-black/30 !text-white backdrop-blur-md sm:max-w-[260px]"
          />
          <button type="button" onClick={onNewTrip} aria-label={t("New trip")} title={t("New trip")} className="grid size-9 shrink-0 place-items-center rounded-full bg-white/85 text-[#1f1d1b] shadow-md backdrop-blur hover:bg-white">
            <Plus size={16} />
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <CrewStack crew={crew} canRemove={isOwner} onRemove={(email) => removeFromCrew(bundle, email)} />
          <button type="button" onClick={onEditTrip} aria-label={t("Edit trip")} title={t("Edit trip")} className="grid size-9 place-items-center rounded-full bg-white/85 text-[#1f1d1b] shadow-md backdrop-blur hover:bg-white">
            <Pencil size={14} />
          </button>
        </div>
      </div>

      {countdown !== null && (
        <span className="absolute right-4 top-16 rounded-full bg-black/35 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
          <Plane size={12} className="mr-1 inline" />
          {countdown} {countdown === 1 ? t("day to go") : t("days to go")}
        </span>
      )}

      <motion.div
        initial={{ y: 16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        key={trip.id}
        className="absolute inset-x-3 bottom-3 rounded-[22px] bg-white/90 p-4 text-[#1f1d1b] shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:left-5 sm:bottom-5 sm:w-[330px]"
      >
        <h1 className="flex items-center gap-2 text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
          <span className="min-w-0 truncate">{trip.title}</span>
          {!isOwner && <span className="shrink-0 rounded-full bg-sky/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0369a1]">Shared</span>}
        </h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6b6560]">
          <span className="flex items-center gap-1">
            <CalendarDays size={12} /> {rangeLabel(trip.start, trip.end)}
          </span>
          {trip.time && (
            <span className="flex items-center gap-1">
              <Clock size={12} /> {formatTime(trip.time)}
            </span>
          )}
          <span className="flex min-w-0 items-center gap-1">
            <MapPin size={12} className="shrink-0 text-[#ea580c]" /> <span className="truncate">{trip.destination}</span>
          </span>
        </p>
        <div className="relative isolate mt-3 h-28 overflow-hidden rounded-2xl bg-[#eef2f3] sm:h-32">
          {trip.lat !== undefined ? (
            <button type="button" onClick={onExpand} className="absolute inset-0 z-[1]" aria-label={t("Open map")} />
          ) : null}
          {trip.lat !== undefined ? (
            <TripMap center={[trip.lat, trip.lng!]} zoom={10} pins={pins} interactive={false} />
          ) : (
            <button type="button" onClick={onExpand} className="grid size-full place-items-center text-xs font-semibold text-[#6b6560]">
              <span className="flex items-center gap-1.5">
                <Search size={14} /> {t("Locate destination")}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onExpand}
            aria-label={t("Expand map")}
            className="absolute right-2 top-2 z-[2] grid size-8 place-items-center rounded-full bg-[#1f1d1b] text-white shadow-lg transition hover:scale-105"
          >
            <Expand size={14} />
          </button>
        </div>
      </motion.div>
    </section>
  );
}

function MapModal({
  open,
  bundle,
  onClose,
  onDestination,
  onStop,
}: {
  open: boolean;
  bundle: TripBundle;
  onClose: () => void;
  onDestination: (p: Place) => void;
  onStop: (p: Place) => void;
}) {
  const { t } = useTranslation();
  const { trip, plans } = bundle;
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Place | null>(null);
  const [view, setView] = useState<{ c: [number, number]; z: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setView(trip.lat !== undefined ? { c: [trip.lat, trip.lng!], z: 11 } : { c: [46.8, 8.2], z: 3 });
    setPicked(null);
    setResults(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const pins = [
    ...(trip.lat !== undefined ? [{ id: trip.id, lat: trip.lat, lng: trip.lng!, label: trip.destination, main: true }] : []),
    ...plans.filter((p) => p.lat !== undefined).map((p) => ({ id: p.id, lat: p.lat!, lng: p.lng!, label: `${p.title} - ${fmt(p.date, { day: "numeric", month: "short" })}` })),
    ...(picked ? [{ id: "picked", lat: picked.lat, lng: picked.lng, label: picked.name }] : []),
  ];
  const pick = (p: Place) => {
    setPicked(p);
    setResults(null);
    setView({ c: [p.lat, p.lng], z: 13 });
  };

  return (
    <AnimatePresence>
      {open && view && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] bg-black/45 p-2 backdrop-blur-sm sm:p-6" onClick={onClose}>
          <motion.div
            initial={{ scale: 0.96, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
            className="relative isolate mx-auto size-full max-w-6xl overflow-hidden rounded-[24px] shadow-2xl"
          >
            <TripMap center={view.c} zoom={view.z} pins={pins} onDrop={(lat, lng) => setPicked({ name: `Pinned spot (${lat.toFixed(3)}, ${lng.toFixed(3)})`, lat, lng })} />

            <div className="absolute inset-x-3 top-3 z-[1000] sm:right-auto sm:w-[420px]">
              <form
                className="flex items-center gap-2 rounded-full bg-white/95 p-1.5 pl-4 text-[#1f1d1b] shadow-xl backdrop-blur"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!q.trim()) return;
                  setBusy(true);
                  setResults(await searchPlaces(q).catch(() => []));
                  setBusy(false);
                }}
              >
                <Search size={16} className="shrink-0 text-[#a39e97]" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Locate destination - city, landmark...")} aria-label="Search places" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#a39e97]" />
                <button type="submit" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#ea580c] text-white">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
                </button>
              </form>
              {results && (
                <ul className="mt-2 max-h-72 overflow-auto rounded-2xl bg-white/95 p-1 text-[#1f1d1b] shadow-xl backdrop-blur">
                  {results.length === 0 && <li className="px-3 py-2 text-xs text-[#6b6560]">{t("No places found")}</li>}
                  {results.map((r) => (
                    <li key={r.name + r.lat}>
                      <button type="button" onClick={() => pick(r)} className="flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-black/5">
                        <MapPin size={13} className="mt-0.5 shrink-0 text-[#ea580c]" /> <span className="line-clamp-2">{r.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button type="button" onClick={onClose} aria-label="Close map" className="absolute right-3 top-3 z-[1000] hidden size-10 place-items-center rounded-full bg-white/95 text-[#1f1d1b] shadow-xl sm:grid">
              <X size={18} />
            </button>
            <button type="button" onClick={onClose} aria-label="Close map" className="absolute bottom-3 right-3 z-[1000] grid size-11 place-items-center rounded-full bg-[#1f1d1b] text-white shadow-xl sm:hidden">
              <X size={18} />
            </button>

            <AnimatePresence>
              {picked && (
                <motion.div
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 20, opacity: 0 }}
                  className="absolute inset-x-3 bottom-16 z-[1000] rounded-2xl bg-white/95 p-3 text-[#1f1d1b] shadow-2xl backdrop-blur sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[380px]"
                >
                  <p className="line-clamp-2 text-sm font-semibold">{picked.name}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDestination({ ...picked, name: picked.name.split(",").slice(0, 2).join(",").trim() });
                        setPicked(null);
                      }}
                      className="h-9 flex-1 rounded-xl bg-[#ea580c] text-xs font-semibold text-white"
                    >
                      {t("Set as destination")}
                    </button>
                    <button type="button" onClick={() => onStop({ ...picked, name: picked.name.split(",").slice(0, 2).join(",").trim() })} className="h-9 flex-1 rounded-xl bg-black/5 text-xs font-semibold">
                      {t("Add as a stop")}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {!picked && (
              <p className="pointer-events-none absolute bottom-4 left-1/2 z-[1000] hidden -translate-x-1/2 rounded-full bg-black/55 px-3 py-1.5 text-xs text-white sm:block">
                {t("Search, or click the map to drop a pin")}
              </p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Same day parts as the Today greeting: late night, morning, afternoon, evening
const PERIODS = [
  {
    title: "Up late,",
    lines: ["Night owls find the best red-eye deals.", "Dreaming of somewhere? Write it down before you sleep.", "The stars are out - so is your wanderlust."],
  },
  {
    title: "Good morning,",
    lines: ["Fuel your day with the enthusiasm of a lifelong explorer.", "Coffee first, then let us plan an escape.", "Every great trip starts with a slow breakfast."],
  },
  {
    title: "Good afternoon,",
    lines: ["Collect moments, not things.", "Halfway through the day - perfect time to plan a detour.", "The world is wide. Go see a little more of it."],
  },
  {
    title: "Good evening,",
    lines: ["Golden hour is the best time to dream up a getaway.", "Sunsets look better from a new place.", "Kick back and pick your next horizon."],
  },
];

function GreetingCard({ onPrompt }: { onPrompt: (text: string, date: ISODate, time?: string) => Promise<void> }) {
  const { t } = useTranslation();
  const name = useSync((s) => displayName(s.user).split(" ")[0]) || t("Traveler");
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = window.setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const period = PERIODS[hour < 5 ? 0 : hour < 12 ? 1 : hour < 17 ? 2 : 3]!;
  const line = period.lines[new Date().getDate() % period.lines.length]!;
  const [text, setText] = useState("");
  const [when, setWhen] = useState<"now" | "tomorrow" | "week" | "custom">("now");
  const [custom, setCustom] = useState(addDays(todayISO(), 2));
  const [busy, setBusy] = useState(false);
  const date = when === "now" ? todayISO() : when === "tomorrow" ? addDays(todayISO(), 1) : when === "week" ? addDays(todayISO(), 7) : custom;

  return (
    <Card className="relative flex shrink-0 flex-col justify-center overflow-hidden text-center lg:h-[380px]">
      <Leaf className="absolute -left-3 top-8 w-16 -rotate-12 text-sage opacity-70" />
      <Leaf className="absolute -right-2 top-4 w-14 rotate-[200deg] text-accent opacity-60" />
      <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold text-accent">
        <Sparkles size={10} /> AI Ready
      </span>
      <h2 className="mx-auto mt-4 max-w-xs text-3xl font-semibold leading-tight tracking-tight">
        {t(period.title)} {name}
      </h2>
      <p className="mx-auto mt-2 max-w-xs text-xs text-ink-soft">{t(line)}</p>
      <form
        className="mx-auto mt-5 flex max-w-md items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || busy) return;
          setBusy(true);
          await onPrompt(text.trim(), date, when === "now" ? nowTime() : undefined);
          setText("");
          setBusy(false);
        }}
      >
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-glass-strong pl-4 pr-3 focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/20">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("I want to...")} aria-label="I want to" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-faint" />
          <Compass size={16} className="shrink-0 text-ink-faint" />
          <Star size={16} className="shrink-0 text-ink-faint" />
        </div>
        <button type="submit" disabled={!text.trim() || busy} aria-label="Send" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-white shadow-lg shadow-accent/30 transition hover:brightness-105 active:scale-95 disabled:opacity-50">
          {busy ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
        <QuickChips
          value={when}
          onPick={setWhen}
          options={[
            { key: "now", label: "Now", icon: <Bell size={11} /> },
            { key: "tomorrow", label: "Tomorrow", icon: <Clock size={11} /> },
            { key: "week", label: "Next week", icon: <Clock size={11} /> },
            { key: "custom", label: "Custom", icon: <CalendarDays size={11} /> },
          ]}
        />
        {when === "custom" && <input type="date" value={custom} onChange={(e) => e.target.value && setCustom(e.target.value)} aria-label="Custom date" className={cn(inputCls, "h-7 w-auto px-2 text-xs")} />}
      </div>
    </Card>
  );
}

function Leaf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 90" className={className} aria-hidden>
      <path d="M30 88 C30 60 30 30 30 4" stroke="currentColor" strokeWidth="1.6" fill="none" />
      {[14, 30, 46, 62].map((y, i) => (
        <path key={y} d={i % 2 ? `M30 ${y} q16 -10 22 -2 q-10 10 -22 2z` : `M30 ${y} q-16 -10 -22 -2 q10 10 22 2z`} fill="currentColor" />
      ))}
    </svg>
  );
}

function TripModal({
  value,
  onClose,
  onSave,
  onDelete,
}: {
  value: Trip | "new" | null;
  onClose: () => void;
  onSave: (t: Trip) => void;
  onDelete: (t: Trip) => void;
}) {
  return (
    <Modal open={!!value} onClose={onClose} title={value === "new" ? "New trip" : "Edit trip"} width="max-w-lg">
      {value && <TripForm key={value === "new" ? "new" : value.id} initial={value === "new" ? undefined : value} onSave={onSave} onDelete={onDelete} />}
    </Modal>
  );
}

function TripForm({ initial, onSave, onDelete }: { initial?: Trip; onSave: (t: Trip) => void; onDelete: (t: Trip) => void }) {
  const { t } = useTranslation();
  const start = addDays(todayISO(), 14);
  const [trip, setTrip] = useState<Trip>(
    initial ?? { id: uid(), title: "", destination: "", start, end: addDays(start, 5), cover: "alps", members: [{ name: "You", color: CREW_COLORS[0]! }] },
  );
  const set = (patch: Partial<Trip>) => setTrip((x) => ({ ...x, ...patch }));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!trip.title.trim()) return;
        onSave({ ...trip, title: trip.title.trim(), end: trip.end < trip.start ? trip.start : trip.end });
      }}
    >
      <Field label="Trip name">
        <input autoFocus value={trip.title} onChange={(e) => set({ title: e.target.value })} placeholder={t("Weekend in Lisbon")} className={inputCls} />
      </Field>
      <Field label="Destination">
        <PlaceField value={trip.destination} placeholder="City or landmark" onChange={(v) => set({ destination: v.name, lat: v.lat ?? trip.lat, lng: v.lng ?? trip.lng })} />
      </Field>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Field label="From">
          <input type="date" value={trip.start} onChange={(e) => e.target.value && set({ start: e.target.value })} className={inputCls} />
        </Field>
        <Field label="To">
          <input type="date" value={trip.end} min={trip.start} onChange={(e) => e.target.value && set({ end: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Departs">
          <input type="time" value={trip.time ?? ""} onChange={(e) => set({ time: e.target.value || undefined })} className={inputCls} />
        </Field>
      </div>
      <Field label="Cover">
        <CoverPicker value={trip.cover} onChange={(cover) => set({ cover })} />
      </Field>
      <PrimaryButton type="submit" disabled={!trip.title.trim()}>
        {initial ? "Save trip" : "Create trip"}
      </PrimaryButton>
      {initial && !initial.ownerId && (
        <button
          type="button"
          onClick={() => window.confirm(t("Delete this trip and its plans?")) && onDelete(initial)}
          className="flex w-full items-center justify-center gap-1.5 text-xs font-medium text-danger"
        >
          <Trash2 size={13} /> {t("Delete trip")}
        </button>
      )}
    </form>
  );
}

