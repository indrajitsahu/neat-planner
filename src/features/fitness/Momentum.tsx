"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PartyPopper } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePlanner } from "@/store";
import { addDays, fmt, fromISO, todayISO, weekDays } from "@/lib/date";
import type { ISODate, Workout } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardHeader, inputCls } from "@/components/ui";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const weekdayIndex = (d: ISODate) => (fromISO(d).getDay() + 6) % 7;

type DayResult = "done" | "missed" | "rest";
const dayResults = (workouts: Workout[], today: ISODate) => {
  const byDay = new Map<ISODate, Workout[]>();
  for (const w of workouts) byDay.set(w.date, [...(byDay.get(w.date) ?? []), w]);
  return (d: ISODate): DayResult => {
    const list = byDay.get(d);
    if (!list?.length) return "rest";
    if (list.some((w) => w.done)) return "done";
    return d < today ? "missed" : "rest";
  };
};

// Day streaks: a day with a done workout extends the streak, a scheduled day that was missed
// resets it, rest days (nothing scheduled) are neutral.
export function useStreaks() {
  const workouts = usePlanner((s) => s.workouts);
  return useMemo(() => {
    const today = todayISO();
    const result = dayResults(workouts, today);
    const dates = [...new Set(workouts.map((w) => w.date))].filter((d) => d <= today).sort();
    let current = 0;
    let best = 0;
    for (const d of dates) {
      const r = result(d);
      if (r === "done") best = Math.max(best, ++current);
      else if (r === "missed") current = 0;
    }
    return { current, best };
  }, [workouts]);
}

export function MomentumChart() {
  const workouts = usePlanner((s) => s.workouts);
  const data = useMemo(() => {
    const today = todayISO();
    const result = dayResults(workouts, today);
    let score = 0;
    return Array.from({ length: 30 }, (_, i) => {
      const date = addDays(today, i - 29);
      const r = result(date);
      score += r === "done" ? 1 : r === "missed" ? -1 : 0;
      return { date, score, r };
    });
  }, [workouts]);

  return (
    <Card className="flex flex-col">
      <CardHeader title="Momentum" meta="Last 30 days" />
      <div className="min-h-44 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="momentum-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--sage)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--sage)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={(d: string) => fmt(d, { month: "short", day: "numeric" })} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={28} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ stroke: "var(--ink-soft)", strokeDasharray: "4 4" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="glass-strong rounded-xl px-3 py-2 text-xs">
                    <p className="font-medium">{fmt(p.date, { weekday: "short", month: "short", day: "numeric" })}</p>
                    <p className={cn(p.r === "done" ? "text-sage" : p.r === "missed" ? "text-danger" : "text-ink-soft")}>
                      {p.r === "done" ? "Worked out" : p.r === "missed" ? "Missed" : "Rest"}
                    </p>
                    <p className="text-ink-soft">Momentum {p.score}</p>
                  </div>
                );
              }}
            />
            <Area type="monotone" dataKey="score" stroke="var(--sage)" strokeWidth={2} fill="url(#momentum-fill)" activeDot={{ r: 4 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-ink-faint">
        From your logged workouts: +1 on a day with a done workout, -1 on a scheduled day you missed, flat on rest days and today until you tick it.
      </p>
    </Card>
  );
}

export function WeeklyPlan({ date }: { date: ISODate }) {
  const plan = usePlanner((s) => s.settings.fitnessPlan);
  const setPlan = usePlanner((s) => s.setFitnessPlan);
  const active = weekdayIndex(date);
  return (
    <Card>
      <CardHeader title="Weekly plan" meta="Repeats every week" />
      <ul className="space-y-1.5">
        {WEEKDAYS.map((w, i) => (
          <li key={w} className="flex items-center gap-2">
            <span className={cn("w-10 shrink-0 rounded-lg py-1 text-center text-xs font-semibold", i === active ? "bg-inverse text-on-inverse" : "text-ink-soft")}>{w}</span>
            <input
              key={plan[i]}
              defaultValue={plan[i]}
              onBlur={(e) => e.target.value !== plan[i] && setPlan(i, e.target.value.trim())}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              placeholder="Rest"
              aria-label={`${w} plan`}
              className={cn(inputCls, "h-8")}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

// Fires once when this week's done count reaches the goal (not on page load).
export function GoalCelebration() {
  const workouts = usePlanner((s) => s.workouts);
  const goal = usePlanner((s) => s.settings.fitnessWeeklyGoal);
  const days = weekDays(todayISO());
  const done = workouts.filter((w) => w.done && w.date >= days[0] && w.date <= days[6]).length;
  const prev = useRef<number | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const before = prev.current;
    prev.current = done;
    if (before === null || before >= goal || done < goal) return;
    setShow(true);
    import("canvas-confetti").then(({ default: confetti }) =>
      confetti({ particleCount: 120, spread: 75, origin: { y: 0.25 }, disableForReducedMotion: true }),
    );
    const t = window.setTimeout(() => setShow(false), 4500);
    return () => window.clearTimeout(t);
  }, [done, goal]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-3"
        >
          <div className="glass-strong flex items-center gap-2.5 rounded-full px-5 py-3 text-sm font-medium">
            <PartyPopper size={18} className="text-accent" />
            Weekly goal hit - {done}/{goal} workouts. Great work!
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
