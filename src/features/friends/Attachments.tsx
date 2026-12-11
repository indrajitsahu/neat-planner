"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { BellRing, CalendarCheck, CalendarDays, Check, MapPin, X } from "lucide-react";
import { usePlanner } from "@/store";
import { fmt, formatTime, todayISO } from "@/lib/date";
import type { DmAttachment, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { sanitizeUrl, validateImageFile } from "@/lib/security";
import { Field, PrimaryButton, inputCls } from "@/components/ui";
import { useTranslation } from "@/i18n";
import { reminderLabel } from "@/features/reminders/Reminders";
import { Cover } from "@/features/travel/Cover";
import { CoverPicker } from "@/features/travel/shared";

// Images only: scaled to 900px wide and re-encoded until the data URL is under ~400 KB
export async function compressPhoto(file: File): Promise<string> {
  validateImageFile(file);
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 900 / img.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  let q = 0.82;
  let url = canvas.toDataURL("image/webp", q);
  while (url.length > 400_000 * 1.37 && q > 0.3) {
    q -= 0.12;
    url = canvas.toDataURL("image/webp", q);
  }
  return url;
}

const when = (date: ISODate, time?: string) => `${fmt(date, { weekday: "short", day: "numeric", month: "short" })}${time ? ` - ${formatTime(time)}` : ""}`;

export function AttachmentCard({ a, mine, onPatch }: { a: DmAttachment; mine: boolean; onPatch: (next: DmAttachment) => void }) {
  const { t } = useTranslation();
  const addReminder = usePlanner((s) => s.addReminder);
  const addEvent = usePlanner((s) => s.addEvent);
  const [zoom, setZoom] = useState(false);

  if (a.type === "photo")
    return (
      <>
        <button type="button" onClick={() => setZoom(true)} aria-label="Open photo" className="block overflow-hidden rounded-2xl border border-line">
          <img src={sanitizeUrl(a.dataUrl)} alt={a.caption ?? "Shared photo"} className="max-h-60 w-56 max-w-full object-cover" />
          {a.caption && <span className="block bg-glass-strong px-3 py-1.5 text-left text-[13px]">{a.caption}</span>}
        </button>
        {zoom &&
          createPortal(
            <div role="dialog" aria-label="Photo" className="fixed inset-0 z-[90] grid place-items-center bg-black/80 p-6" onClick={() => setZoom(false)}>
              <img src={sanitizeUrl(a.dataUrl)} alt={a.caption ?? ""} className="max-h-full max-w-full rounded-2xl shadow-2xl" />
              <button type="button" aria-label="Close" className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/15 text-white">
                <X size={18} />
              </button>
            </div>,
            document.body,
          )}
      </>
    );

  const box = "w-60 max-w-full overflow-hidden rounded-2xl border border-line bg-glass-strong shadow-sm";

  if (a.type === "reminder")
    return (
      <div className={box}>
        <div className="flex gap-2.5 p-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
            <BellRing size={17} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">{a.title}</span>
            <span className="block text-[11px] text-ink-soft">{reminderLabel(a.triggerAt)}</span>
          </span>
        </div>
        {mine ? (
          <p className="px-2.5 pb-2.5 text-[11px] font-semibold text-ink-faint">{a.saved ? t("Saved by your friend") : t("Shared reminder")}</p>
        ) : a.saved ? (
          <p className="flex items-center gap-1 px-2.5 pb-2.5 text-[11px] font-semibold text-sage">
            <Check size={12} /> {t("Saved to your reminders")}
          </p>
        ) : (
          <div className="px-2.5 pb-2.5">
            <button
              type="button"
              onClick={() => {
                addReminder(a.title, a.triggerAt.slice(0, 10), a.triggerAt, a.sourceTab ?? "today");
                onPatch({ ...a, saved: true });
              }}
              className="h-8 w-full rounded-full bg-accent text-xs font-semibold text-white hover:brightness-105"
            >
              {t("Save to my Reminders")}
            </button>
          </div>
        )}
      </div>
    );

  const status = a.status ?? "pending";
  return (
    <div className={box}>
      {a.cover && (
        <span className="block h-24 overflow-hidden">
          <Cover value={a.cover} />
        </span>
      )}
      <div className="flex gap-2.5 p-2.5">
        {!a.cover && (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky/20 text-sky">
            <CalendarDays size={17} />
          </span>
        )}
        <span className="min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-faint">{t(a.type === "event" ? "Event" : "Proposed activity")}</span>
          <span className="block truncate text-[13px] font-semibold">{a.title}</span>
          <span className="block text-[11px] text-ink-soft">{when(a.date, a.time)}</span>
          {a.location && (
            <span className="flex items-center gap-1 truncate text-[11px] text-ink-faint">
              <MapPin size={10} /> {a.location}
            </span>
          )}
        </span>
      </div>
      {status === "pending" && !mine ? (
        <div className="flex gap-1.5 px-2.5 pb-2.5">
          <button type="button" onClick={() => onPatch({ ...a, status: "declined" })} className="h-8 flex-1 rounded-full border border-accent text-xs font-semibold text-accent hover:bg-accent/10">
            {t("Decline")}
          </button>
          <button
            type="button"
            onClick={() => {
              addEvent({ title: a.title, date: a.date, time: a.time, note: a.location });
              onPatch({ ...a, status: "accepted" });
            }}
            className="flex h-8 flex-[1.6] items-center justify-center gap-1 rounded-full bg-accent text-xs font-semibold text-white hover:brightness-105"
          >
            <CalendarCheck size={13} /> {t("Add to Calendar")}
          </button>
        </div>
      ) : (
        <p className={cn("px-2.5 pb-2.5 text-[11px] font-semibold", status === "accepted" ? "text-sage" : "text-ink-faint")}>
          {status === "pending" ? t("Waiting for a reply") : status === "accepted" ? t("Accepted - added to the calendar") : t("Declined")}
        </p>
      )}
    </div>
  );
}

// Pick an existing reminder or write a quick one
export function ReminderShare({ onSend }: { onSend: (a: DmAttachment) => void }) {
  const { t } = useTranslation();
  const reminders = usePlanner((s) => s.reminders).filter((r) => r.triggerAt && !r.doneOn);
  const [title, setTitle] = useState("");
  const [at, setAt] = useState(`${todayISO()}T18:00`);
  return (
    <div className="space-y-3">
      {reminders.length > 0 && (
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {reminders.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onSend({ type: "reminder", title: r.text, triggerAt: r.triggerAt!, sourceTab: r.sourceTab })}
                className="flex w-full items-center gap-2.5 rounded-xl bg-track/60 px-3 py-2 text-left hover:bg-track"
              >
                <BellRing size={14} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{r.text}</span>
                <span className="shrink-0 text-[11px] text-ink-faint">{reminderLabel(r.triggerAt!)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-2 border-t border-line pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim() && at) onSend({ type: "reminder", title: title.trim(), triggerAt: at, sourceTab: "today" });
        }}
      >
        <p className="text-xs font-semibold text-ink-faint">{t("Or create a quick reminder")}</p>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Call mom")} aria-label="Reminder" className={inputCls} />
        <div className="flex gap-2">
          <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} aria-label="When" className={inputCls} />
          <button type="submit" disabled={!title.trim()} className="h-10 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-white disabled:opacity-40">
            {t("Share")}
          </button>
        </div>
      </form>
    </div>
  );
}

// Share a calendar event, or propose a new activity
export function EventShare({ onSend }: { onSend: (a: DmAttachment) => void }) {
  const { t } = useTranslation();
  const today = todayISO();
  const events = usePlanner((s) => s.events)
    .filter((e) => e.date >= today)
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const [mode, setMode] = useState<"events" | "propose">(events.length ? "events" : "propose");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [cover, setCover] = useState("");
  const tab = (m: typeof mode, label: string) => (
    <button type="button" onClick={() => setMode(m)} className={cn("h-8 flex-1 rounded-full text-xs font-semibold", mode === m ? "bg-inverse text-on-inverse" : "text-ink-soft hover:text-ink")}>
      {t(label)}
    </button>
  );
  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-full bg-track p-1">
        {tab("events", "My events")}
        {tab("propose", "Propose activity")}
      </div>
      {mode === "events" ? (
        events.length ? (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {events.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => onSend({ type: "event", title: e.title, date: e.date, time: e.time, location: e.note, status: "pending" })}
                  className="flex w-full items-center gap-2.5 rounded-xl bg-track/60 px-3 py-2 text-left hover:bg-track"
                >
                  <CalendarDays size={14} className="shrink-0 text-sky" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{e.title}</span>
                  <span className="shrink-0 text-[11px] text-ink-faint">{when(e.date, e.time)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-ink-faint">{t("No upcoming events")}</p>
        )
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim())
              onSend({ type: "proposal", title: title.trim(), date, time: time || undefined, location: location.trim() || undefined, cover: cover || undefined, status: "pending" });
          }}
        >
          <Field label="Activity">
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Sunset at the lake")} className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Date">
              <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Time">
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <Field label="Location (optional)">
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Marine Drive" className={inputCls} />
          </Field>
          <Field label="Cover image (optional)">
            <CoverPicker value={cover} onChange={setCover} />
          </Field>
          <PrimaryButton type="submit" disabled={!title.trim()}>
            {t("Send proposal")}
          </PrimaryButton>
        </form>
      )}
    </div>
  );
}
