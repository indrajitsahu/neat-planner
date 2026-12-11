"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownRight, CalendarDays, ChevronLeft, ChevronRight, Clock, Hand, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { addDays, addMonths, fmt, formatTime, monthGrid, startOfMonth, todayISO } from "@/lib/date";
import type { ISODate, TripMember, TripPlan } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardHeader, IconButton } from "@/components/ui";
import { useTranslation } from "@/i18n";
import { Cover } from "./Cover";
import { AvatarStack } from "./shared";

type View = "week" | "month" | "year" | "list";
type Step = 1 | 6 | 12;

const TINTS = ["var(--sky)", "var(--accent)", "var(--sage)", "var(--pink)"];
const byTime = (a: TripPlan, b: TripPlan) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""));
const hourLabel = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "AM" : "PM"}`;
const hourOf = (p: TripPlan) => Number(p.time!.slice(0, 2));
const timeRange = (p: TripPlan) => (p.time ? formatTime(p.time) + (p.endTime ? ` - ${formatTime(p.endTime)}` : "") : "Any time");

// Teams-style rows: 24 hours, four 6-hour blocks, or AM / PM; untimed plans get their own row
function rows(step: Step, anyTime: boolean) {
  const list: { key: string; label: string; minH: string; match: (p: TripPlan) => boolean }[] = [];
  const minH = step === 1 ? "min-h-16" : step === 6 ? "min-h-28" : "min-h-40";
  if (anyTime) list.push({ key: "any", label: "Any time", minH: "min-h-16", match: (p) => !p.time });
  for (let b = 0; b < 24 / step; b++)
    list.push({
      key: String(b * step),
      label: step === 1 ? hourLabel(b) : step === 6 ? `${hourLabel(b * 6)} - ${hourLabel(b * 6 + 6)}` : b === 0 ? "AM" : "PM",
      minH,
      match: (p) => !!p.time && Math.floor(hourOf(p) / step) === b,
    });
  return list;
}

type Hover = { plan: TripPlan; rect: DOMRect; pinned: boolean };

export function Schedule({
  plans,
  members,
  anchor: initial,
  onAdd,
  onEdit,
  onDelete,
}: {
  plans: TripPlan[];
  members: TripMember[];
  anchor: ISODate;
  onAdd: (date: ISODate) => void;
  onEdit: (p: TripPlan) => void;
  onDelete: (p: TripPlan) => void;
}) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState(initial);
  const [view, setView] = useState<View>("week");
  const [step, setStep] = useState<Step>(1);
  const [hand, setHand] = useState(false);
  const [panning, setPanning] = useState(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const viewport = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  useEffect(() => setAnchor(initial), [initial]);

  const sorted = useMemo(() => [...plans].sort(byTime), [plans]);
  const today = todayISO();
  // A rolling 7 days from the anchor, so a trip's first day leads the grid
  const week = Array.from({ length: 7 }, (_, i) => addDays(anchor, i));
  const month = startOfMonth(anchor);
  const year = anchor.slice(0, 4);
  const weekPlans = sorted.filter((p) => p.date >= week[0]! && p.date <= week[6]!);
  const tint = (p: TripPlan) => TINTS[sorted.indexOf(p) % TINTS.length];

  // Week view at 1h: open the window at the first planned hour (or 8 AM) instead of midnight
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const first = Math.min(8, ...weekPlans.filter((p) => p.time).map(hourOf));
    const row = view === "week" && step === 1 ? el.querySelector<HTMLElement>(`[data-row="${first}"]`) : null;
    el.scrollTop = row ? row.offsetTop - 44 : 0;
  }, [view, step, anchor]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (plan: TripPlan, el: HTMLElement, pinned = false) => {
    window.clearTimeout(hideTimer.current);
    setHover({ plan, rect: el.getBoundingClientRect(), pinned });
  };
  const hide = () => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setHover((h) => (h?.pinned ? h : null)), 160);
  };
  // Hover on mouse, tap to pin on touch
  const chipProps = (p: TripPlan) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => !pan.current && show(p, e.currentTarget),
    onMouseLeave: hide,
    onFocus: (e: React.FocusEvent<HTMLElement>) => show(p, e.currentTarget),
    onBlur: hide,
    onClick: (e: React.MouseEvent<HTMLElement>) => show(p, e.currentTarget, true),
  });

  // Hand tool: drag anywhere in the window to pan both ways
  const startPan = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = viewport.current;
    if (!hand || !el || e.button !== 0) return;
    e.preventDefault();
    pan.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
    setPanning(true);
    setHover(null);
    const move = (ev: PointerEvent) => {
      const p = pan.current!;
      const dx = ev.clientX - p.x;
      const dy = ev.clientY - p.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) p.moved = true;
      el.scrollLeft = p.left - dx;
      el.scrollTop = p.top - dy;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setPanning(false);
      // The click that ends a drag must not open or add a plan
      window.setTimeout(() => (pan.current = null), 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const shift = (dir: number) => setAnchor(view === "week" ? addDays(anchor, dir * 7) : addMonths(anchor, view === "month" ? dir : dir * 12));
  const label =
    view === "week"
      ? `${fmt(week[0]!, { day: "numeric", month: "short" })} - ${fmt(week[6]!, { day: "numeric", month: "short" })}`
      : view === "month"
        ? fmt(month, { month: "long", year: "numeric" })
        : view === "year"
          ? year
          : t("All plans");

  return (
    <Card className="flex h-[520px] shrink-0 flex-col">
      <CardHeader
        className="mb-3"
        title="Upcoming schedule"
        action={
          <span className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHand((h) => !h)}
              aria-pressed={hand}
              aria-label={t("Hand tool")}
              title={t("Hand tool: drag to pan")}
              className={cn("grid size-8 place-items-center rounded-full transition", hand ? "bg-inverse text-on-inverse" : "bg-track text-ink-soft hover:text-ink")}
            >
              <Hand size={15} />
            </button>
            <IconButton aria-label="Add plan" onClick={() => onAdd(anchor >= today ? anchor : today)}>
              <Plus size={16} />
            </IconButton>
          </span>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {view !== "list" && (
          <IconButton variant="ghost" aria-label="Previous" onClick={() => shift(-1)}>
            <ChevronLeft size={15} />
          </IconButton>
        )}
        <span className="flex h-8 items-center gap-1.5 px-1 text-xs font-semibold">
          <CalendarDays size={13} /> {label}
        </span>
        {view !== "list" && (
          <IconButton variant="ghost" aria-label="Next" onClick={() => shift(1)}>
            <ChevronRight size={15} />
          </IconButton>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {view === "week" && <Segmented label="Interval" value={step} onChange={setStep} options={([1, 6, 12] as const).map((s) => ({ value: s, label: `${s}h` }))} />}
          <Segmented
            label="View"
            value={view}
            onChange={setView}
            options={(["week", "month", "year", "list"] as const).map((v) => ({ value: v, label: t(v[0]!.toUpperCase() + v.slice(1)) }))}
          />
        </div>
      </div>

      <div
        ref={viewport}
        onPointerDown={startPan}
        onClickCapture={(e) => {
          if (pan.current?.moved) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onScroll={() => setHover((h) => (h?.pinned ? h : null))}
        className={cn(
          "relative min-h-0 flex-1 overflow-auto overscroll-contain rounded-2xl border border-line",
          hand && "touch-none select-none",
          hand && (panning ? "cursor-grabbing" : "cursor-grab"),
        )}
      >
        {view === "week" && (
          <div className="grid min-w-[760px] grid-cols-[76px_repeat(7,minmax(0,1fr))]">
            <span className="sticky left-0 top-0 z-20 border-b border-line bg-canvas" />
            {week.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onAdd(d)}
                title={t("Add plan")}
                className={cn(
                  "sticky top-0 z-10 border-b border-l border-line bg-canvas py-2.5 text-center text-xs transition hover:bg-track",
                  d === today ? "border-b-2 border-b-accent font-semibold text-accent" : "text-ink-soft",
                )}
              >
                {fmt(d, { weekday: "short" })} {fmt(d, { day: "numeric" })}
              </button>
            ))}
            {rows(step, weekPlans.some((p) => !p.time)).map((row) => (
              <Fragment key={row.key}>
                <span data-row={row.key} className="sticky left-0 z-[5] border-t border-line bg-canvas px-2 pt-2 text-right text-[10.5px] font-medium leading-tight text-ink-faint">
                  {t(row.label)}
                </span>
                {week.map((d) => (
                  <div key={d} className={cn("flex flex-col gap-1.5 border-l border-t border-line p-1.5", row.minH)}>
                    {weekPlans
                      .filter((p) => p.date === d && row.match(p))
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          {...chipProps(p)}
                          style={{ ["--tint" as string]: tint(p) }}
                          className="group/plan relative rounded-xl rounded-l-sm p-2 pb-4 text-left transition hover:-translate-y-0.5 hover:shadow-md tint-pill"
                        >
                          {p.cover && step !== 1 && (
                            <span className="mb-1.5 block h-9 overflow-hidden rounded-lg">
                              <Cover value={p.cover} />
                            </span>
                          )}
                          <span className="line-clamp-2 text-[12px] font-semibold leading-tight">{p.title}</span>
                          <span className="mt-1 flex items-center gap-1 text-[10px] text-ink-soft">
                            <Clock size={10} /> {p.time ? formatTime(p.time) : t("Any time")}
                          </span>
                          <ArrowDownRight size={11} className="absolute bottom-1 right-1 text-ink-faint transition group-hover/plan:text-accent" />
                        </button>
                      ))}
                  </div>
                ))}
              </Fragment>
            ))}
          </div>
        )}

        {view === "month" && (
          <div className="min-w-[560px] p-2">
            <div className="mb-1 grid grid-cols-7 text-center text-[11px] text-ink-faint">
              {monthGrid(month)
                .slice(0, 7)
                .map((d) => (
                  <span key={d}>{fmt(d, { weekday: "short" })}</span>
                ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthGrid(month).map((d) => {
                const inMonth = d.startsWith(month.slice(0, 7));
                const list = sorted.filter((p) => p.date === d);
                return (
                  <div key={d} className={cn("flex min-h-[84px] min-w-0 flex-col gap-0.5 rounded-xl p-1", inMonth ? "bg-glass" : "opacity-40")}>
                    <button type="button" onClick={() => onAdd(d)} className={cn("self-start rounded-full px-1.5 text-[11px] tabular-nums", d === today && "bg-accent font-semibold text-white")}>
                      {fmt(d, { day: "numeric" })}
                    </button>
                    {list.slice(0, 3).map((p) => (
                      <button key={p.id} type="button" {...chipProps(p)} style={{ ["--tint" as string]: tint(p) }} className="truncate rounded-md rounded-l-sm px-1 py-0.5 text-left text-[10.5px] font-medium tint-pill">
                        {p.title}
                      </button>
                    ))}
                    {list.length > 3 && <span className="px-1 text-[10px] text-ink-faint">+{list.length - 3}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {view === "year" && (
          <div className="grid min-w-[520px] grid-cols-3 gap-3 p-3 xl:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}-01`).map((m) => (
              <div key={m} className="rounded-2xl bg-glass p-2">
                <button
                  type="button"
                  onClick={() => {
                    setAnchor(m);
                    setView("month");
                  }}
                  className={cn("mb-1 px-1 text-xs font-semibold hover:text-accent", m.slice(0, 7) === today.slice(0, 7) && "text-accent")}
                >
                  {fmt(m, { month: "long" })}
                </button>
                <div className="grid grid-cols-7 gap-px text-center text-[9.5px] tabular-nums">
                  {monthGrid(m).map((d) => {
                    if (!d.startsWith(m.slice(0, 7))) return <span key={d} />;
                    const first = sorted.find((p) => p.date === d);
                    return first ? (
                      <button key={d} type="button" {...chipProps(first)} style={{ background: tint(first) }} className="grid aspect-square place-items-center rounded-full font-semibold text-white">
                        {fmt(d, { day: "numeric" })}
                      </button>
                    ) : (
                      <span key={d} className={cn("grid aspect-square place-items-center rounded-full text-ink-faint", d === today && "text-accent ring-1 ring-accent")}>
                        {fmt(d, { day: "numeric" })}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {view === "list" && (
          <div className="space-y-3 p-2">
            {sorted.length === 0 && <p className="py-10 text-center text-sm text-ink-faint">{t("No plans yet")}</p>}
            {[...new Set(sorted.map((p) => p.date))].map((d) => (
              <section key={d}>
                <h3 className="sticky top-0 z-[1] bg-canvas/90 px-1 py-1 text-[11px] font-semibold text-ink-soft backdrop-blur">{fmt(d, { weekday: "long", day: "numeric", month: "long" })}</h3>
                <ul className="mt-1 space-y-2">
                  {sorted
                    .filter((p) => p.date === d)
                    .map((p) => (
                      <li key={p.id}>
                        <button type="button" {...chipProps(p)} style={{ ["--tint" as string]: tint(p) }} className="flex w-full items-center gap-3 rounded-2xl rounded-l-md p-2 text-left tint-pill">
                          <span className="h-12 w-16 shrink-0 overflow-hidden rounded-xl">
                            <Cover value={p.cover} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{p.title}</span>
                            <span className="flex flex-wrap gap-x-2 text-xs text-ink-soft">
                              <span>{timeRange(p)}</span>
                              {p.location && <span className="truncate">{p.location}</span>}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      <HoverCard
        hover={hover}
        members={members}
        onKeep={() => window.clearTimeout(hideTimer.current)}
        onLeave={hide}
        onClose={() => setHover(null)}
        onEdit={(p) => {
          setHover(null);
          onEdit(p);
        }}
        onDelete={(p) => {
          setHover(null);
          onDelete(p);
        }}
      />
    </Card>
  );
}

function Segmented<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full bg-track p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded-full px-2.5 py-1 text-xs font-medium transition", value === o.value ? "bg-glass-strong text-ink shadow-sm" : "text-ink-soft hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function HoverCard({
  hover,
  members,
  onKeep,
  onLeave,
  onClose,
  onEdit,
  onDelete,
}: {
  hover: Hover | null;
  members: TripMember[];
  onKeep: () => void;
  onLeave: () => void;
  onClose: () => void;
  onEdit: (p: TripPlan) => void;
  onDelete: (p: TripPlan) => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!hover?.pinned) return;
    const close = (e: Event) => {
      if (!(e.target as HTMLElement).closest?.("[data-plan-card]")) onClose();
    };
    const t = window.setTimeout(() => document.addEventListener("pointerdown", close), 0);
    window.addEventListener("scroll", onClose, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [hover?.pinned, onClose]);
  if (typeof document === "undefined") return null;

  const W = 300;
  const H = 330;
  let pos = { left: 0, top: 0 };
  if (hover) {
    const r = hover.rect;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - W / 2), window.innerWidth - W - 8);
    const below = r.bottom + 8 + H < window.innerHeight;
    pos = { left, top: below ? r.bottom + 8 : Math.max(8, r.top - H - 8) };
  }
  const p = hover?.plan;

  return createPortal(
    <AnimatePresence>
      {p && (
        <motion.div
          key={p.id}
          data-plan-card
          role="dialog"
          aria-label={p.title}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 420, damping: 30 }}
          onMouseEnter={onKeep}
          onMouseLeave={onLeave}
          className="fixed z-[70] overflow-hidden rounded-[22px] border border-line bg-[var(--bg)] shadow-2xl"
          style={{ ...pos, width: W }}
        >
          <div className="h-36 overflow-hidden">
            <Cover value={p.cover} />
          </div>
          <div className="space-y-2 p-4">
            <h3 className="text-lg font-semibold leading-tight">{p.title}</h3>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
              <span className="flex items-center gap-1">
                <CalendarDays size={12} /> {fmt(p.date, { weekday: "short", day: "numeric", month: "short" })}
              </span>
              <span className="flex items-center gap-1">
                <Clock size={12} /> {timeRange(p)}
              </span>
            </p>
            {p.location && (
              <p className="flex items-center gap-1 text-xs text-ink-soft">
                <MapPin size={12} className="shrink-0 text-accent" /> <span className="truncate">{p.location}</span>
              </p>
            )}
            {p.notes && <p className="line-clamp-2 text-xs text-ink-faint">{p.notes}</p>}
            <div className="flex items-center justify-between pt-1">
              <AvatarStack members={members} size={24} ring="var(--bg)" />
              <span className="flex gap-1.5">
                <button type="button" onClick={() => onEdit(p)} className="flex h-8 items-center gap-1 rounded-full bg-track px-3 text-xs font-semibold hover:text-ink">
                  <Pencil size={12} /> {t("Edit")}
                </button>
                <button type="button" onClick={() => onDelete(p)} aria-label={t("Delete")} className="grid size-8 place-items-center rounded-full bg-danger/10 text-danger hover:bg-danger/20">
                  <Trash2 size={13} />
                </button>
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
