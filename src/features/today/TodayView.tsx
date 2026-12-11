"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, GripVertical, RotateCcw } from "lucide-react";
import { GridLayout, getCompactor, useContainerWidth, type LayoutItem } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import { usePlanner } from "@/store";
import { useDayProgress, useProgressSource } from "@/store/hooks";
import { dayProgress, type Count } from "@/store/selectors";
import { addDays, fmt, formatTime, todayISO, weekDays, weekRangeLabel } from "@/lib/date";
import type { GridCell, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardHeader, DragHandleContext, IconButton, PillButton, ProgressBar, ProgressRing, Strike } from "@/components/ui";
import { DayRings } from "@/components/shell/Brand";
import { ComingUpCard, RemindersCard, ScheduleCard, TrackersCard } from "./DayPanels";
import { NutritionCard } from "@/features/nutrition/Nutrition";
import { displayName, useSync } from "@/lib/sync";
import { useTranslation } from "@/i18n";
import { greeting } from "@/i18n/translations";

function Greeting() {
  const name = useSync((s) => displayName(s.user).split(" ")[0]) || "friend";
  const [hour, setHour] = useState(() => new Date().getHours());
  const { lang } = useTranslation();
  useEffect(() => {
    const id = window.setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return <p className="mt-3 max-w-md text-base text-ink-soft sm:text-lg">{greeting(lang, hour, name)}</p>;
}

const DEFAULT_ORDER = ["work", "fitness", "self-care", "nutrition", "trackers", "schedule", "coming-up", "reminders"];
const ROW = 8; // px per grid row; each card carries its own 16px bottom gap so heights stay exact
const GAP = 16;
const BREAKPOINTS = [
  { key: "lg", min: 1000, cols: 12, w: 4 },
  { key: "md", min: 700, cols: 8, w: 4 },
] as const;

function TodayCard({ id, date }: { id: string; date: ISODate }) {
  switch (id) {
    case "work":
      return <WorkColumn date={date} />;
    case "fitness":
      return <FitnessColumn date={date} />;
    case "self-care":
      return <SelfCareColumn date={date} />;
    case "schedule":
      return <ScheduleCard date={date} />;
    case "trackers":
      return <TrackersCard date={date} />;
    case "coming-up":
      return <ComingUpCard date={date} />;
    case "reminders":
      return <RemindersCard date={date} />;
    case "nutrition":
      return <NutritionCard date={date} />;
  }
  return null;
}

// Default: the three progress tiles across the top, the rest packed into the shortest column
function packDefault(cols: number, w: number, rows: (id: string) => number): GridCell[] {
  const tops = Array<number>(cols / w).fill(0);
  return DEFAULT_ORDER.map((i, k) => {
    const c = k < tops.length ? k : tops.indexOf(Math.min(...tops));
    const y = tops[c]!;
    tops[c] = y + rows(i);
    return { i, x: c * w, y, w };
  });
}

// While dragging nothing else moves; on drop, overlaps are settled by pushing the lower card straight down
const freeCompactor = getCompactor(null, true);

// Free placement: nothing moves unless it overlaps, then it is pushed straight down
function settle(items: LayoutItem[]) {
  const placed: LayoutItem[] = [];
  for (const item of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let hit: LayoutItem | undefined;
    while ((hit = placed.find((p) => p.x < item.x + item.w && item.x < p.x + p.w && p.y < item.y + item.h && item.y < p.y + p.h))) item.y = hit.y + hit.h;
    placed.push(item);
  }
  return placed;
}

function Measured({ id, onSize, children }: { id: string; onSize: (id: string, px: number) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => onSize(id, el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [id, onSize]);
  return (
    <div ref={ref} className="pb-4">
      {children}
    </div>
  );
}

function mobileOrder(cells?: GridCell[]) {
  const order = [...(cells ?? [])].sort((a, b) => a.y - b.y || a.x - b.x).map((c) => c.i).filter((id) => DEFAULT_ORDER.includes(id));
  return [...order, ...DEFAULT_ORDER.filter((id) => !order.includes(id))];
}

const dragHandle = (
  <span
    title="Drag to move"
    className="bento-drag-handle -ml-1.5 grid h-7 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-md text-ink-faint opacity-50 transition hover:bg-track hover:opacity-100 active:cursor-grabbing"
  >
    <GripVertical size={14} />
  </span>
);

function TodayGrid({ date }: { date: ISODate }) {
  const saved = usePlanner((s) => s.settings.todayGridLayout);
  const setSetting = usePlanner((s) => s.setSetting);
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const [heights, setHeights] = useState<Record<string, number>>({});
  const onSize = useCallback((id: string, px: number) => setHeights((h) => (h[id] === px ? h : { ...h, [id]: px })), []);
  const bp = BREAKPOINTS.find((b) => width >= b.min);
  const rows = (id: string) => Math.ceil((heights[id] ?? 320) / ROW);

  let layout: LayoutItem[] = [];
  if (bp) {
    const own = saved?.[bp.key]?.filter((c) => DEFAULT_ORDER.includes(c.i));
    const cells = own?.length
      ? [...own, ...packDefault(bp.cols, bp.w, rows).filter((c) => !own.some((o) => o.i === c.i)).map((c) => ({ ...c, y: 10_000 }))]
      : packDefault(bp.cols, bp.w, rows);
    layout = settle(cells.map((c) => ({ ...c, w: Math.min(c.w, bp.cols), x: Math.min(c.x, bp.cols - Math.min(c.w, bp.cols)), h: rows(c.i) })));
  }
  const ready = DEFAULT_ORDER.every((id) => heights[id]);

  return (
    <div ref={containerRef}>
      {mounted &&
        (bp ? (
          <GridLayout
            width={width}
            layout={layout}
            gridConfig={{ cols: bp.cols, rowHeight: ROW, margin: [GAP, 0], containerPadding: [0, 0] }}
            dragConfig={{ handle: ".bento-drag-handle", threshold: 4 }}
            resizeConfig={{ enabled: false }}
            compactor={freeCompactor}
            onDragStop={(_l, _old, item) => {
              if (!item) return;
              const next = settle(layout.map((c) => (c.i === item.i ? { ...c, x: item.x, y: item.y } : { ...c })));
              setSetting({ todayGridLayout: { ...saved, [bp.key]: next.map(({ i, x, y, w }) => ({ i, x, y, w })) } });
            }}
            className={cn("transition-opacity", !ready && "opacity-0")}
          >
            {DEFAULT_ORDER.map((id) => (
              <div key={id}>
                <Measured id={id} onSize={onSize}>
                  <DragHandleContext.Provider value={dragHandle}>
                    <TodayCard id={id} date={date} />
                  </DragHandleContext.Provider>
                </Measured>
              </div>
            ))}
          </GridLayout>
        ) : (
          // Phones: one column in the desktop order, no dragging so touch scrolling stays smooth
          <div className="space-y-4">
            {mobileOrder(saved?.lg).map((id) => (
              <TodayCard key={id} id={id} date={date} />
            ))}
          </div>
        ))}
    </div>
  );
}

export function TodayView() {
  const date = usePlanner((s) => s.selectedDate);
  const custom = usePlanner((s) => !!s.settings.todayGridLayout);
  const setSetting = usePlanner((s) => s.setSetting);

  return (
    <div className="space-y-4">
      <HeroCard date={date} />
      <WeekStrip date={date} />
      {custom && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setSetting({ todayGridLayout: undefined })}
            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-ink-soft hover:bg-track hover:text-ink"
          >
            <RotateCcw size={13} /> Reset layout
          </button>
        </div>
      )}
      <TodayGrid date={date} />
    </div>
  );
}

function HeroCard({ date }: { date: ISODate }) {
  const p = useDayProgress(date);
  const subtitle = usePlanner((s) => s.dayMeta[date]?.subtitle ?? "");
  const setDayMeta = usePlanner((s) => s.setDayMeta);
  const [editing, setEditing] = useState(false);

  const rows: { label: string; color: string; c: Count }[] = [
    { label: "Trackers", color: "var(--sky)", c: p.trackers },
    { label: "Work", color: "var(--accent)", c: p.work },
    { label: "Wellness", color: "var(--pink)", c: p.wellness },
    { label: "Schedule", color: "var(--sage)", c: p.schedule },
  ];
  const remaining = rows.reduce((a, r) => a + r.c.total - r.c.done, 0);

  return (
    <Card className="grid items-center gap-6 sm:grid-cols-[1fr_auto_minmax(220px,300px)]">
      <div>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{fmt(date, { weekday: "long" })}</h1>
        <Greeting />
        <div className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
          <span>{fmt(date, { month: "short", day: "numeric" })}</span>
          <span className="text-ink-faint">-</span>
          {editing ? (
            <input
              autoFocus
              defaultValue={subtitle}
              placeholder="Name this day"
              aria-label="Day subtitle"
              className="w-40 border-b border-line bg-transparent outline-none"
              onBlur={(e) => {
                setDayMeta(date, { subtitle: e.target.value.trim() });
                setEditing(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setEditing(false);
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-md hover:text-ink"
              title="Rename day"
            >
              {subtitle || <span className="text-ink-faint">Name this day</span>}
            </button>
          )}
        </div>
        <p className="mt-6 text-sm text-ink-soft">
          <span className="text-2xl font-semibold text-ink tabular-nums">{p.overall.pct}%</span> of the day done
        </p>
      </div>

      <div className="hidden justify-self-center sm:block">
        <DayRings
          size={140}
          levels={[
            { color: "var(--accent)", value: p.work.pct },
            { color: "var(--pink)", value: p.wellness.pct },
            { color: "var(--sage)", value: p.schedule.pct },
            { color: "var(--sky)", value: p.trackers.pct },
          ]}
        />
      </div>

      <div>
        <p className="mb-2 text-xs text-ink-faint">
          {remaining === 0 ? "All done" : `${remaining} not done yet`}
        </p>
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center gap-2.5 text-sm">
              <span className="size-2.5 rounded-full" style={{ background: r.color }} />
              <span className="text-ink-soft">{r.label}</span>
              <span className="ml-auto font-medium tabular-nums">
                {r.c.done}/{r.c.total}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function WeekStrip({ date }: { date: ISODate }) {
  const setDate = usePlanner((s) => s.setSelectedDate);
  const src = useProgressSource();
  const today = todayISO();

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <IconButton variant="ghost" aria-label="Previous week" onClick={() => setDate(addDays(date, -7))}>
          <ChevronLeft size={16} />
        </IconButton>
        <span className="min-w-32 text-center text-sm font-medium">{weekRangeLabel(date)}</span>
        <IconButton variant="ghost" aria-label="Next week" onClick={() => setDate(addDays(date, 7))}>
          <ChevronRight size={16} />
        </IconButton>
        <PillButton onClick={() => setDate(today)} active={false} disabled={date === today}>
          Today
        </PillButton>
      </div>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-7 sm:gap-3">
        {weekDays(date).map((d) => {
          const active = d === date;
          const value = dayProgress(src, d).overall.pct;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDate(d)}
              aria-pressed={active}
              className={cn(
                "flex min-w-[72px] flex-1 flex-col items-center gap-2 rounded-[20px] py-3 transition active:scale-95",
                active ? "bg-inverse text-on-inverse shadow-lg" : "glass hover:bg-glass-strong",
              )}
            >
              <span className={cn("text-xs", active ? "opacity-80" : "text-ink-soft")}>
                {fmt(d, { weekday: "short" })}
                {d === today && !active && <span className="ml-1 inline-block size-1.5 rounded-full bg-accent align-middle" />}
              </span>
              <ProgressRing value={value} size={38} stroke={2.5} color={active ? "var(--on-inverse)" : "var(--ink)"}>
                {fmt(d, { day: "numeric" })}
              </ProgressRing>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const workoutName = (types: { id: string; name: string }[], id: string) => types.find((t) => t.id === id)?.name ?? "Workout";

function WorkColumn({ date }: { date: ISODate }) {
  const p = useDayProgress(date);
  return (
    <ProgressColumn title="Work" href="/work" color="var(--accent)" c={p.work} empty="No tasks for this day">
      {p.tasks.slice(0, 4).map((t) => (
        <li key={t.id} className="flex items-center gap-2">
          <span className={cn("size-1.5 shrink-0 rounded-full", t.done ? "bg-ink-faint" : "bg-danger")} />
          <span className="truncate">
            <Strike on={t.done}>{t.title}</Strike>
          </span>
        </li>
      ))}
    </ProgressColumn>
  );
}

function FitnessColumn({ date }: { date: ISODate }) {
  const p = useDayProgress(date);
  const types = usePlanner((s) => s.workoutTypes);
  return (
    <ProgressColumn title="Fitness" href="/fitness" color="var(--sky)" c={p.fitness} empty="Rest day" inverted>
      {p.workouts.map((w) => (
        <li key={w.id} className="flex items-center gap-2">
          <span className={cn("size-1.5 shrink-0 rounded-full", w.done ? "bg-on-inverse/40" : "bg-on-inverse")} />
          <Strike on={w.done}>{workoutName(types, w.typeId)}</Strike>
          <span className="ml-auto text-xs opacity-60">
            {formatTime(w.time)} {w.durationMin} min
          </span>
        </li>
      ))}
    </ProgressColumn>
  );
}

function SelfCareColumn({ date }: { date: ISODate }) {
  const p = useDayProgress(date);
  return (
    <ProgressColumn title="Self-care" href="/self-care" color="var(--pink)" c={p.selfCare} empty="No routine set">
      {p.sections.map((s) => (
        <li key={s.id} className="flex items-center gap-2">
          <span className="size-1.5 shrink-0 rounded-full" style={{ background: s.color }} />
          <span>{s.name}</span>
          <span className="ml-auto text-xs text-ink-faint tabular-nums">
            {s.done}/{s.total}
          </span>
        </li>
      ))}
    </ProgressColumn>
  );
}

function ProgressColumn({
  title,
  href,
  color,
  c,
  empty,
  inverted,
  children,
}: {
  title: string;
  href: string;
  color: string;
  c: Count;
  empty: string;
  inverted?: boolean;
  children: React.ReactNode;
}) {
  // One card per area; Fitness is the high-contrast inverted Bento tile
  return (
    <Card className={cn("flex flex-col", inverted && "!border-transparent !bg-inverse text-on-inverse")}>
      <CardHeader
        className="mb-2"
        title={title}
        action={
          <Link href={href} aria-label={`Open ${title}`} className={cn("grid size-8 place-items-center rounded-full", inverted ? "bg-on-inverse/15 hover:bg-on-inverse/25" : "bg-track hover:text-ink")}>
            <ArrowUpRight size={15} />
          </Link>
        }
      />
      <p className="flex items-baseline gap-1.5">
        <span className="text-5xl font-semibold leading-none tracking-tight tabular-nums">{c.done}</span>
        <span className={cn("text-2xl font-medium tabular-nums", inverted ? "opacity-40" : "text-ink-faint")}>/{c.total}</span>
        <span className={cn("ml-auto text-sm font-medium tabular-nums", inverted ? "opacity-70" : "text-ink-soft")}>{c.pct}%</span>
      </p>
      <div className="mt-3">
        <ProgressBar value={c.pct} color={inverted ? "var(--on-inverse)" : color} hatched />
      </div>
      <ul className={cn("mt-4 flex-1 space-y-2 text-sm", inverted ? "opacity-80" : "text-ink-soft")}>
        {c.total === 0 ? <li className="opacity-70">{empty}</li> : children}
      </ul>
    </Card>
  );
}
