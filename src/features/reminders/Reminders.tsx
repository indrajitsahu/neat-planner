"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, BellRing, Check } from "lucide-react";
import { usePlanner } from "@/store";
import { Popover } from "@/components/Select";
import { inputCls } from "@/components/ui";
import { TABS } from "@/lib/tabs";
import { dueLabel } from "@/lib/tasks";
import type { ReminderRepeat } from "@/lib/types";
import { pushToast, reminderNotif } from "@/features/notifications/notify";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

const pad = (n: number) => String(n).padStart(2, "0");
export const localStamp = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const reminderLabel = (at: string) =>
  `${dueLabel(at.slice(0, 10))}, ${new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;

export const tabLabel = (slug?: string) => TABS.find((t) => t.slug === slug)?.label ?? "Today";

function nextTrigger(at: string, repeat: ReminderRepeat) {
  const d = new Date(at);
  if (repeat === "daily") d.setDate(d.getDate() + 1);
  if (repeat === "weekly") d.setDate(d.getDate() + 7);
  if (repeat === "monthly") d.setMonth(d.getMonth() + 1);
  return localStamp(d);
}

export const useItemReminder = (itemId: string) =>
  usePlanner((s) => s.reminders.find((r) => r.sourceItemId === itemId && !r.doneOn));

// One-tap save for touch and mouse users, beside every reminder time picker
export function TickButton({ disabled, label }: { disabled?: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:bg-track disabled:text-ink-faint disabled:shadow-none"
    >
      <Check size={17} strokeWidth={2.6} />
    </button>
  );
}

// Quick presets shared by chips: today evening (or +1h if later), tomorrow 9, next Monday 9
export function quickStamp(kind: "today" | "tomorrow" | "week") {
  const d = new Date();
  if (kind === "today") {
    if (d.getHours() < 17) d.setHours(18, 0, 0, 0);
    else d.setHours(d.getHours() + 1, 0, 0, 0);
  } else {
    d.setDate(d.getDate() + (kind === "tomorrow" ? 1 : (8 - d.getDay()) % 7 || 7));
    d.setHours(9, 0, 0, 0);
  }
  return localStamp(d);
}

// Preset list plus "Pick a date & time"; used by the Work modal and every tab's bell
export function ReminderPicker({ value, onPick }: { value?: string; onPick: (at: string) => void }) {
  const [custom, setCustom] = useState(false);
  const at = (days: number, h: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(h, 0, 0, 0);
    return d;
  };
  const later = new Date(Date.now() + 3 * 3600_000);
  later.setMinutes(0, 0, 0);
  const monday = at((8 - new Date().getDay()) % 7 || 7, 9);
  const item = "flex w-full items-center justify-between gap-6 rounded-xl px-3 py-2 text-left hover:bg-track";

  if (custom)
    return (
      <form
        className="space-y-2 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = String(new FormData(e.currentTarget).get("at"));
          if (v) onPick(v);
        }}
      >
        <div className="flex gap-1.5">
          <input name="at" type="datetime-local" autoFocus defaultValue={value ?? localStamp(later)} aria-label="Reminder time" className={cn(inputCls, "h-10 px-2 text-xs")} />
          <TickButton label="Save reminder" />
        </div>
      </form>
    );
  return (
    <>
      {later.toDateString() === new Date().toDateString() && (
        <button type="button" className={item} onClick={() => onPick(localStamp(later))}>
          Later today <span className="text-ink-faint">{later.toLocaleTimeString([], { hour: "numeric" })}</span>
        </button>
      )}
      <button type="button" className={item} onClick={() => onPick(localStamp(at(1, 9)))}>
        Tomorrow <span className="text-ink-faint">9 AM</span>
      </button>
      <button type="button" className={item} onClick={() => onPick(localStamp(monday))}>
        Next week <span className="text-ink-faint">Mon, 9 AM</span>
      </button>
      <button type="button" className={item} onClick={() => setCustom(true)}>
        Pick a date & time
      </button>
    </>
  );
}

// Reminder menu for one item, anchored to any button
export function ReminderPopover({
  open,
  anchorRef,
  onClose,
  tab,
  itemId,
  title,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  tab: string;
  itemId: string;
  title: string;
}) {
  const rem = useItemReminder(itemId);
  const setItemReminder = usePlanner((s) => s.setItemReminder);
  return (
    <Popover open={open} anchorRef={anchorRef} onClose={onClose} align="right" className="w-64">
      {rem?.triggerAt && (
        <div className="mb-1 flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-xs">
          <span className="text-ink-soft">{reminderLabel(rem.triggerAt)}</span>
          <button type="button" onClick={() => (setItemReminder(tab, itemId, title, undefined), onClose())} className="font-medium text-danger">
            Remove
          </button>
        </div>
      )}
      {open && <ReminderPicker value={rem?.triggerAt} onPick={(at) => (setItemReminder(tab, itemId, title, at), onClose())} />}
    </Popover>
  );
}

// Compact bell for any row: set, change or clear the item reminder
export function ReminderBell({ tab, itemId, title, className }: { tab: string; itemId: string; title: string; className?: string }) {
  const rem = useItemReminder(itemId);
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={rem?.triggerAt ? `Reminder ${reminderLabel(rem.triggerAt)} for ${title}` : `Remind me about ${title}`}
        title={rem?.triggerAt ? `Reminder: ${reminderLabel(rem.triggerAt)}` : "Remind me"}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full hover:bg-track",
          rem ? "text-accent" : "text-ink-faint opacity-60 hover:text-ink hover:opacity-100",
          className,
        )}
      >
        {rem ? <BellRing size={14} /> : <Bell size={14} />}
      </button>
      <ReminderPopover open={open} anchorRef={ref} onClose={() => setOpen(false)} tab={tab} itemId={itemId} title={title} />
    </>
  );
}

export function NotificationsToggle({ compact }: { compact?: boolean }) {
  const on = usePlanner((s) => Boolean(s.settings.desktopNotifications));
  const setSetting = usePlanner((s) => s.setSetting);
  const [msg, setMsg] = useState("");
  const { t } = useTranslation();
  const toggle = async () => {
    setMsg("");
    if (on) return setSetting({ desktopNotifications: false });
    if (!("Notification" in window)) return setMsg("This browser does not support notifications.");
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (p !== "granted") return setMsg("Notifications are blocked. Allow them in your browser's site settings.");
    setSetting({ desktopNotifications: true });
  };
  if (compact)
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        title={msg || (on ? "Desktop notifications on" : "Turn on desktop notifications")}
        aria-label={on ? "Turn off desktop notifications" : "Turn on desktop notifications"}
        className={cn("grid size-9 place-items-center rounded-full hover:bg-track", on ? "text-accent" : "text-ink-faint")}
      >
        {on ? <BellRing size={16} /> : <BellOff size={16} />}
      </button>
    );
  return (
    <div>
      <button type="button" onClick={toggle} aria-pressed={on} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-track/60 px-4 py-3 text-left text-sm">
        <span>
          <span className="block font-medium">{t("Desktop notifications")}</span>
          <span className="text-xs text-ink-faint">Show reminders as system notifications while the app is open</span>
        </span>
        <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition", on ? "bg-accent" : "bg-line")}>
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
        </span>
      </button>
      {msg && <p className="mt-1.5 text-xs text-danger">{msg}</p>}
    </div>
  );
}

// Checks every 15 s for due reminders: shows a toast and, if enabled, a system notification
export function ReminderEngine() {
  const router = useRouter();
  const update = usePlanner((s) => s.updateReminder);

  useEffect(() => {
    const check = () => {
      const s = usePlanner.getState();
      const now = localStamp(new Date());
      const due = s.reminders.filter((r) => r.triggerAt && !r.doneOn && !r.notified && r.triggerAt <= now);
      if (!due.length) return;
      for (const r of due) {
        pushToast(reminderNotif(r, true));
        // A repeating reminder rolls straight on to its next time
        update(r.id, r.repeat ? { triggerAt: nextTrigger(r.triggerAt!, r.repeat), notified: false } : { notified: true });
      }
      if (s.settings.desktopNotifications && "Notification" in window && Notification.permission === "granted") {
        for (const r of due) {
          const n = new Notification(r.text, { body: `Reminder from ${tabLabel(r.sourceTab)}`, tag: r.id });
          n.onclick = () => {
            window.focus();
            router.push(`/${r.sourceTab ?? "today"}`);
            n.close();
          };
        }
      }
    };
    check();
    const id = window.setInterval(check, 15_000);
    return () => window.clearInterval(id);
  }, [router, update]);

  return null;
}
