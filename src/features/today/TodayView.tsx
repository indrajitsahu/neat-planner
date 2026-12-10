"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { usePlanner } from "@/store";
import { useDayProgress, useProgressSource } from "@/store/hooks";
import { dayProgress, type Count } from "@/store/selectors";
import { addDays, fmt, formatTime, todayISO, weekDays, weekRangeLabel } from "@/lib/date";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, IconButton, PillButton, ProgressBar, ProgressRing, Strike } from "@/components/ui";
import { PebbleStack } from "@/components/shell/PebbleLogo";
import { ComingUpCard, RemindersCard, ScheduleCard, TrackersCard } from "./DayPanels";
import { NutritionCard } from "@/features/nutrition/Nutrition";
import { displayName, useSync } from "@/lib/sync";

function greetingFor(hour: number, name: string) {
  if (hour < 5) return `Up this late, ${name}? Ready to conquer the night?`;
  if (hour < 12) return `Good morning, ${name}. Let's make today count.`;
  if (hour < 17) return `Afternoon, ${name}. Keep the momentum going.`;
  return `Good evening, ${name}. Wrapping up strong?`;
}

function Greeting() {
  const name = useSync((s) => displayName(s.user).split(" ")[0]) || "friend";
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = window.setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return <p className="mt-3 max-w-md text-base text-ink-soft sm:text-lg">{greetingFor(hour, name)}</p>;
}

export function TodayView() {
  const date = usePlanner((s) => s.selectedDate);
  return (
    <div className="space-y-4">
      <HeroCard date={date} />
      <WeekStrip date={date} />
      <ProgressCards date={date} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.15fr_1fr_0.95fr]">
        <ScheduleCard date={date} />
        <TrackersCard date={date} />
        <div className="space-y-4 md:col-span-2 xl:col-span-1">
          <ComingUpCard date={date} />
          <RemindersCard date={date} />
          <NutritionCard date={date} />
        </div>
      </div>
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
        <PebbleStack
          size={132}
          levels={[
            { color: "var(--sage)", value: p.schedule.pct },
            { color: "var(--pink)", value: p.wellness.pct },
            { color: "var(--accent)", value: p.work.pct },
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

function ProgressCards({ date }: { date: ISODate }) {
  const p = useDayProgress(date);
  const types = usePlanner((s) => s.workoutTypes);
  const typeName = (id: string) => types.find((t) => t.id === id)?.name ?? "Workout";

  return (
    <section className="glass grid rounded-[28px] md:grid-cols-3">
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
      <ProgressColumn title="Fitness" href="/fitness" color="var(--accent)" c={p.fitness} empty="Rest day">
        {p.workouts.map((w) => (
          <li key={w.id} className="flex items-center gap-2">
            <span className={cn("size-1.5 shrink-0 rounded-full", w.done ? "bg-ink-faint" : "bg-ink")} />
            <Strike on={w.done}>{typeName(w.typeId)}</Strike>
            <span className="ml-auto text-xs text-ink-faint">
              {formatTime(w.time)} {w.durationMin} min
            </span>
          </li>
        ))}
      </ProgressColumn>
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
    </section>
  );
}

function ProgressColumn({
  title,
  href,
  color,
  c,
  empty,
  children,
}: {
  title: string;
  href: string;
  color: string;
  c: Count;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col border-t border-line p-5 first:border-t-0 sm:p-6 md:border-t-0 md:border-l md:first:border-l-0">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <span className="text-2xl font-semibold tabular-nums">{c.pct}%</span>
      </div>
      <div className="mt-3">
        <ProgressBar value={c.pct} color={color} />
      </div>
      <p className="mt-2 text-xs text-ink-faint">
        {c.done} of {c.total} done
      </p>
      <ul className="mt-3 flex-1 space-y-2 text-sm text-ink-soft">
        {c.total === 0 ? <li className="text-ink-faint">{empty}</li> : children}
      </ul>
      <Link href={href} className="mt-4 inline-flex items-center gap-1 self-start text-sm text-ink-soft hover:text-ink">
        Open <ArrowRight size={14} />
      </Link>
    </div>
  );
}
