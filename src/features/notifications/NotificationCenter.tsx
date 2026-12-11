"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, CalendarClock, Check, CheckCheck, ChevronLeft, ChevronRight, Clock, MessageCircle, Plane, Receipt, Trash2, X, type LucideIcon } from "lucide-react";
import { Popover } from "@/components/Select";
import { relativeTime } from "@/lib/tasks";
import { useSync } from "@/lib/sync";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { loadInbox, loadSharedTrips, useInboxRealtime } from "@/features/travel/cloud";
import { closeToast, dismiss, markRead, patchNotifs, pushToast, snoozeFor, useNotifications, useToastQueue, type Notif, type NotifCat } from "./notify";

const ICONS: Record<NotifCat, LucideIcon> = { reminders: BellRing, messages: MessageCircle, trips: Plane, schedule: CalendarClock, bills: Receipt };
const TINT: Record<NotifCat, string> = { reminders: "var(--accent)", messages: "var(--sky)", trips: "var(--pink)", schedule: "var(--sage)", bills: "var(--danger)" };
const FILTERS = ["All", "Unread", "Reminders", "Messages", "Trips", "Schedule", "Bills"] as const;

const snooze = (n: Notif) => (n.snooze ? n.snooze() : snoozeFor(n.id, 10));

function CatIcon({ cat, size = 34 }: { cat: NotifCat; size?: number }) {
  const Icon = ICONS[cat];
  return (
    <span className="grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size, color: TINT[cat], background: `color-mix(in oklab, ${TINT[cat]} 15%, transparent)` }}>
      <Icon size={size * 0.45} />
    </span>
  );
}

export function NotificationBell() {
  const { t } = useTranslation();
  const router = useRouter();
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const { visible, unread, state } = useNotifications();
  // Saved data only exists in the browser, so the count waits for mount to match the server HTML
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const count = mounted ? unread.length : 0;
  const shown = visible.filter((n) => (filter === "All" ? true : filter === "Unread" ? !state.read.includes(n.id) : n.cat === filter.toLowerCase()));

  const go = (n: Notif) => {
    markRead([n.id]);
    setOpen(false);
    router.push(n.href);
  };

  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
        aria-expanded={open}
        className={cn("relative grid size-9 place-items-center rounded-full transition hover:bg-track", open && "bg-track")}
      >
        <Bell size={16} />
        {count > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-danger ring-2 ring-[var(--bg)]" />}
      </button>
      <Popover open={open} anchorRef={ref} onClose={() => setOpen(false)} align="right" className="max-h-none w-[min(390px,calc(100vw-24px))] rounded-[22px] p-0">
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
          <span className="text-[15px] font-semibold">{t("Notifications")}</span>
          <span className="flex gap-1 text-xs font-medium">
            <button type="button" onClick={() => markRead(visible.map((n) => n.id))} disabled={!unread.length} className="flex items-center gap-1 rounded-full px-2 py-1 text-ink-soft hover:bg-track hover:text-ink disabled:opacity-40">
              <CheckCheck size={13} /> {t("Mark all read")}
            </button>
            <button type="button" onClick={() => dismiss(shown.map((n) => n.id))} disabled={!shown.length} className="flex items-center gap-1 rounded-full px-2 py-1 text-ink-soft hover:bg-track hover:text-ink disabled:opacity-40">
              <Trash2 size={12} /> {t("Clear")}
            </button>
          </span>
        </div>
        <FilterStrip>
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition", filter === f ? "bg-inverse text-on-inverse" : "bg-track text-ink-soft hover:text-ink")}
            >
              {t(f)}
              {f === "Unread" && unread.length > 0 && <span className="ml-1 opacity-70">{unread.length}</span>}
            </button>
          ))}
        </FilterStrip>
        <ul className="max-h-[min(60vh,460px)] overflow-y-auto border-t border-line p-1.5">
          {shown.length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-faint">{t("You're all caught up")}</li>}
          {shown.map((n) => {
            const isUnread = !state.read.includes(n.id);
            return (
              <li key={n.id} className="group rounded-2xl p-2.5 hover:bg-track/60">
                <div className="flex items-start gap-3">
                  <CatIcon cat={n.cat} />
                  <button type="button" onClick={() => go(n)} className="min-w-0 flex-1 text-left">
                    <span className="flex items-center gap-1.5">
                      <span className={cn("truncate text-[13px]", isUnread ? "font-semibold" : "font-medium text-ink-soft")}>{n.title}</span>
                      {isUnread && <span className="size-1.5 shrink-0 rounded-full bg-danger" />}
                    </span>
                    <span className="block truncate text-xs text-ink-faint">{n.sub}</span>
                  </button>
                  <span className="shrink-0 text-[10.5px] text-ink-faint">{relativeTime(n.at)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1 pl-[46px] text-[11px] font-medium">
                  <Action onClick={() => go(n)}>{t("Open")}</Action>
                  {n.done && (
                    <Action
                      onClick={() => {
                        n.done!();
                        dismiss([n.id]);
                      }}
                    >
                      <Check size={11} /> {t("Mark done")}
                    </Action>
                  )}
                  <Action onClick={() => snooze(n)}>
                    <Clock size={11} /> {t("Snooze")}
                  </Action>
                  <Action onClick={() => dismiss([n.id])}>
                    <X size={11} /> {t("Dismiss")}
                  </Action>
                </div>
              </li>
            );
          })}
        </ul>
      </Popover>
    </>
  );
}

// Filter pills with < > buttons, like the tab bar: arrows dim at either end
function FilterStrip({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const update = () => {
    const el = ref.current;
    if (el) setEdge({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  };
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const arrow = (dir: -1 | 1, enabled: boolean) => (
    <button
      type="button"
      onClick={() => ref.current?.scrollBy({ left: dir * 160, behavior: "smooth" })}
      disabled={!enabled}
      aria-label={dir < 0 ? "Scroll filters left" : "Scroll filters right"}
      className="grid size-7 shrink-0 place-items-center rounded-full text-ink-soft transition hover:bg-track hover:text-ink disabled:pointer-events-none disabled:opacity-25"
    >
      {dir < 0 ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
    </button>
  );
  return (
    <div className="flex items-center gap-1 px-2 pb-2">
      {arrow(-1, edge.left)}
      <div ref={ref} onScroll={update} className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {children}
      </div>
      {arrow(1, edge.right)}
    </div>
  );
}

function Action({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-1 rounded-full bg-track px-2 py-0.5 text-ink-soft transition hover:text-ink">
      {children}
    </button>
  );
}

// Loads cloud trips and inbox app-wide, toasts live notifications once, renders the toast stack
export function Toaster() {
  const router = useRouter();
  const { t } = useTranslation();
  const userId = useSync((s) => s.user?.id);
  const toasts = useToastQueue((s) => s.toasts);
  const { visible, state } = useNotifications();

  useEffect(() => {
    loadSharedTrips();
    loadInbox();
  }, [userId]);
  useInboxRealtime(userId);

  // Reminders are toasted by the reminder engine when they fire; everything else here, once
  const fresh = visible.filter((n) => n.live && n.cat !== "reminders" && !state.toasted.includes(n.id));
  const freshKey = fresh.map((n) => n.id).join();
  useEffect(() => {
    if (!fresh.length) return;
    fresh.slice(0, 3).forEach(pushToast);
    patchNotifs((s) => ({ toasted: [...new Set([...s.toasted, ...fresh.map((n) => n.id)])] }));
  }, [freshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 top-3 z-[75] flex flex-col gap-2 md:inset-x-auto md:bottom-5 md:right-5 md:top-auto md:w-96">
      <AnimatePresence>
        {toasts.map((n) => (
          <motion.div
            key={n.id}
            role="alert"
            layout
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40 }}
            className="pointer-events-auto rounded-2xl border border-line bg-canvas p-3.5 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <CatIcon cat={n.cat} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="truncate text-xs text-ink-faint">{n.sub}</p>
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => {
                  dismiss([n.id]);
                  closeToast(n.id);
                }}
                className="grid size-7 shrink-0 place-items-center rounded-full text-ink-faint hover:bg-track hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 pl-12 text-xs font-medium">
              {n.done && (
                <button
                  type="button"
                  onClick={() => {
                    n.done!();
                    dismiss([n.id]);
                    closeToast(n.id);
                  }}
                  className="flex items-center gap-1 rounded-full bg-inverse px-3 py-1.5 text-on-inverse"
                >
                  <Check size={13} /> {t("Mark done")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  snooze(n);
                  closeToast(n.id);
                }}
                className="rounded-full bg-track px-3 py-1.5 hover:text-ink"
              >
                {t("Snooze 10m")}
              </button>
              <button
                type="button"
                onClick={() => {
                  markRead([n.id]);
                  closeToast(n.id);
                  router.push(n.href);
                }}
                className="rounded-full bg-track px-3 py-1.5 hover:text-ink"
              >
                {t("Open")}
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
