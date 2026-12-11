"use client";

import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { usePlanner } from "@/store";
import { useSync } from "@/lib/sync";
import { addDays, formatTime, todayISO } from "@/lib/date";
import type { Reminder } from "@/lib/types";
import { localStamp, reminderLabel } from "@/features/reminders/Reminders";
import { useTravelCloud } from "@/features/travel/cloud";
import { dmPreview } from "@/features/travel/Chat";

export type NotifCat = "reminders" | "messages" | "trips" | "schedule" | "bills";

export type Notif = {
  id: string;
  cat: NotifCat;
  title: string;
  sub: string;
  at: number;
  href: string;
  live?: boolean; // happening now: worth a toast
  done?: () => void;
  snooze?: () => void;
};

export type NotifState = { read: string[]; dismissed: string[]; toasted: string[]; snoozed: Record<string, number> };
const EMPTY: NotifState = { read: [], dismissed: [], toasted: [], snoozed: {} };
const cap = (ids: string[]) => ids.slice(-300);

export const useNotifState = () => usePlanner((s) => s.settings.notifs) ?? EMPTY;

export function patchNotifs(fn: (s: NotifState) => Partial<NotifState>) {
  const { settings, setSetting } = usePlanner.getState();
  const cur = { ...EMPTY, ...settings.notifs };
  const next = { ...cur, ...fn(cur) };
  setSetting({ notifs: { read: cap(next.read), dismissed: cap(next.dismissed), toasted: cap(next.toasted), snoozed: next.snoozed } });
}

export const markRead = (ids: string[]) => patchNotifs((s) => ({ read: [...new Set([...s.read, ...ids])] }));
export const dismiss = (ids: string[]) => patchNotifs((s) => ({ dismissed: [...new Set([...s.dismissed, ...ids])] }));
export const snoozeFor = (id: string, mins: number) => patchNotifs((s) => ({ snoozed: { ...s.snoozed, [id]: Date.now() + mins * 60_000 } }));

// Toast queue shared by the reminder engine and live notifications
export const useToastQueue = create<{ toasts: Notif[] }>(() => ({ toasts: [] }));
export const pushToast = (n: Notif) => useToastQueue.setState((s) => ({ toasts: [...s.toasts.filter((t) => t.id !== n.id), n].slice(-4) }));
export const closeToast = (id: string) => useToastQueue.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));

export function reminderNotif(r: Reminder, live = false): Notif {
  const update = usePlanner.getState().updateReminder;
  return {
    id: `rem:${r.id}:${r.triggerAt}`,
    cat: "reminders",
    title: r.text,
    sub: r.triggerAt ? reminderLabel(r.triggerAt) : "Reminder",
    at: r.triggerAt ? new Date(r.triggerAt).getTime() : Date.now(),
    href: `/${r.sourceTab ?? "today"}`,
    live,
    done: () => update(r.id, { doneOn: todayISO(), repeat: undefined }),
    snooze: () => update(r.id, { triggerAt: localStamp(new Date(Date.now() + 10 * 60_000)), notified: false }),
  };
}

const inDays = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const dayDiff = (a: string, b: string) => Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86_400_000);

// Everything worth a heads-up across the planner, rebuilt every minute
export function useNotifications() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const s = usePlanner((x) => x);
  const signedIn = useSync((x) => !!x.user);
  const cloudTrips = useTravelCloud((x) => x.trips);
  const cloudDms = useTravelCloud((x) => x.dms);
  const state = useNotifState();

  const all = useMemo(() => {
    const today = todayISO();
    const tomorrow = addDays(today, 1);
    const nowStamp = localStamp(new Date(now));
    const soonStamp = localStamp(new Date(now + 24 * 3600_000));
    const nowHM = nowStamp.slice(11);
    const list: Notif[] = [];

    for (const r of s.reminders) if (!r.doneOn && r.triggerAt && r.triggerAt <= soonStamp) list.push(reminderNotif(r));

    for (const t of s.tasks)
      if (!t.done && (t.date === tomorrow || (t.date === today && (!t.time || t.time >= nowHM))))
        list.push({
          id: `task:${t.id}:${t.date}`,
          cat: "schedule",
          title: t.title,
          sub: `Task due ${t.date === today ? "today" : "tomorrow"}${t.time ? `, ${formatTime(t.time)}` : ""}`,
          at: new Date(`${t.date}T${t.time ?? "09:00"}`).getTime(),
          href: "/work",
          done: () => usePlanner.getState().toggleTask(t.id),
        });

    for (const e of s.events)
      if (e.date === tomorrow || (e.date === today && (!e.time || e.time >= nowHM))) {
        const at = new Date(`${e.date}T${e.time ?? "09:00"}`).getTime();
        list.push({
          id: `event:${e.id}:${e.date}`,
          cat: "schedule",
          title: e.title,
          sub: `${e.date === today ? "Today" : "Tomorrow"}${e.time ? `, ${formatTime(e.time)}` : ""}`,
          at,
          href: "/calendar",
          live: !!e.time && e.date === today && at - now < 30 * 60_000,
        });
      }

    for (const w of s.workouts)
      if (!w.done && w.date === today)
        list.push({
          id: `workout:${w.id}:${w.date}`,
          cat: "schedule",
          title: `Workout: ${s.workoutTypes.find((x) => x.id === w.typeId)?.name ?? "Training"}`,
          sub: `Today${w.time ? `, ${formatTime(w.time)}` : ""} - ${w.durationMin} min`,
          at: new Date(`${w.date}T${w.time ?? "07:00"}`).getTime(),
          href: "/fitness",
          done: () => usePlanner.getState().toggleWorkout(w.id),
        });

    const month = today.slice(0, 7);
    for (const b of s.bills) {
      if (b.paidMonths.includes(month)) continue;
      const due = `${month}-${String(b.dueDay).padStart(2, "0")}`;
      const n = dayDiff(due, today);
      if (n < 0 || n > 2) continue;
      list.push({
        id: `bill:${b.id}:${month}`,
        cat: "bills",
        title: `${b.name} bill due ${inDays(n)}`,
        sub: `Amount ${b.amount.toLocaleString()}`,
        at: new Date(due).getTime(),
        href: "/money",
        live: n <= 1,
        done: () => usePlanner.getState().toggleBillPaid(b.id, month),
      });
    }

    for (const l of s.groceryLists) {
      if (l.date !== today && l.date !== tomorrow) continue;
      const left = s.groceryItems.filter((i) => i.listId === l.id && !i.got).length;
      if (left)
        list.push({
          id: `grocery:${l.id}:${l.date}`,
          cat: "reminders",
          title: `${left} item${left === 1 ? "" : "s"} to buy`,
          sub: `${l.title} - ${l.date === today ? "today" : "tomorrow"}`,
          at: new Date(`${l.date}T10:00`).getTime(),
          href: "/groceries",
        });
    }

    for (const trip of [...s.trips, ...cloudTrips.map((b) => b.trip)]) {
      const n = dayDiff(trip.start, today);
      if (n < 0 || n > 2) continue;
      list.push({
        id: `trip:${trip.id}:${trip.start}`,
        cat: "trips",
        title: `Trip to ${trip.destination.split(",")[0] || trip.title} ${inDays(n)}`,
        sub: trip.title,
        at: new Date(`${trip.start}T${trip.time ?? "09:00"}`).getTime(),
        href: "/travel",
        live: true,
      });
    }

    for (const m of s.tripMessages)
      if (m.authorId !== "me" && m.proposal?.status === "pending")
        list.push({ id: `prop:${m.id}`, cat: "trips", title: `${m.authorName} proposed ${m.proposal.title}`, sub: "Accept or reject in Travel", at: m.at, href: "/travel" });

    for (const m of signedIn ? cloudDms : s.directMessages)
      if (!m.fromMe && now - m.at < 7 * 86_400_000)
        list.push({
          id: `dm:${m.id}`,
          cat: "messages",
          title: m.authorName,
          sub: dmPreview(m),
          at: m.at,
          href: "/friends",
          live: now - m.at < 10 * 60_000,
        });

    return list.sort((a, b) => b.at - a.at);
  }, [s, signedIn, cloudTrips, cloudDms, now]);

  const visible = all.filter((n) => !state.dismissed.includes(n.id) && !((state.snoozed[n.id] ?? 0) > now));
  const unread = visible.filter((n) => !state.read.includes(n.id));
  return { visible, unread, state };
}
