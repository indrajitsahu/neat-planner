"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePlanner } from "@/store";
import { useCurrency } from "@/lib/fx";
import { addDays, fmt, todayISO } from "@/lib/date";
import { EXPENSE_CATEGORIES, billsInRange, categoryMeta, round2, sum } from "@/lib/money";
import type { ExpenseCategory, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { inputCls } from "@/components/ui";
import { Select } from "@/components/Select";

const WINDOWS = ["7D", "14D", "30D", "All", "Custom"] as const;
type Win = (typeof WINDOWS)[number];

export function DailyTrend() {
  const expenses = usePlanner((s) => s.expenses);
  const bills = usePlanner((s) => s.bills);
  const { money, toDisplay, currency } = useCurrency();
  const today = todayISO();
  const [win, setWin] = useState<Win>("30D");
  const [category, setCategory] = useState<ExpenseCategory | "all">("all");
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);

  const earliest = useMemo(() => expenses.reduce((min, e) => (e.date < min ? e.date : min), today), [expenses, today]);
  const range = useMemo(() => {
    if (win === "Custom") return from <= to ? { start: from, end: to } : { start: to, end: from };
    if (win === "All") return { start: earliest, end: today };
    return { start: addDays(today, -(Number(win.replace("D", "")) - 1)), end: today };
  }, [win, from, to, earliest, today]);

  const data = useMemo(() => {
    const days = new Map<ISODate, Map<ExpenseCategory, number>>();
    for (let d = range.start; d <= range.end; d = addDays(d, 1)) days.set(d, new Map());
    const add = (date: ISODate, cat: ExpenseCategory, amount: number) => {
      const day = days.get(date);
      if (!day || (category !== "all" && cat !== category)) return;
      day.set(cat, round2((day.get(cat) ?? 0) + amount));
    };
    for (const e of expenses) add(e.date, e.category, e.amount);
    for (const o of billsInRange(bills, range)) add(o.due, o.bill.category, o.bill.amount);
    return [...days.entries()].map(([date, cats]) => {
      const top = [...cats.entries()].sort((a, b) => b[1] - a[1])[0];
      const total = sum([...cats.values()]);
      return { date, total: toDisplay(total), base: total, top: top ? categoryMeta(top[0]).label : undefined };
    });
  }, [expenses, bills, range, category, toDisplay]);

  const total = sum(data.map((d) => d.base));
  const peak = data.reduce((p, d) => (d.base > p.base ? d : p), data[0]);
  const compact = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { notation: "compact", maximumFractionDigits: 1 });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-full bg-track p-0.5">
          {WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={win === w}
              onClick={() => setWin(w)}
              className={cn("rounded-full px-3 py-1 text-xs font-medium transition", win === w ? "bg-inverse text-on-inverse" : "text-ink-soft hover:text-ink")}
            >
              {w}
            </button>
          ))}
        </div>
        {win === "Custom" && (
          <div className="flex items-center gap-1.5">
            <input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} aria-label="From" className={cn(inputCls, "h-8 w-36")} />
            <span className="text-xs text-ink-faint">to</span>
            <input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} aria-label="To" className={cn(inputCls, "h-8 w-36")} />
          </div>
        )}
        <Select
          ariaLabel="Category filter"
          value={category}
          onChange={setCategory}
          align="right"
          className="ml-auto h-8 w-auto rounded-full px-3 text-xs font-medium"
          options={[
            { value: "all" as const, label: "All categories" },
            ...EXPENSE_CATEGORIES.map((c) => ({ value: c.key, label: c.label, dot: c.color })),
          ]}
        />
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span>
          <span className="text-ink-soft">Total </span>
          <span className="font-semibold tabular-nums">{money(total)}</span>
        </span>
        <span>
          <span className="text-ink-soft">Daily avg </span>
          <span className="font-semibold tabular-nums">{money(data.length ? total / data.length : 0)}</span>
        </span>
        {peak && peak.base > 0 && (
          <span>
            <span className="text-ink-soft">Peak </span>
            <span className="font-semibold tabular-nums">{money(peak.base)}</span>
            <span className="text-ink-faint"> on {fmt(peak.date, { month: "short", day: "numeric" })}</span>
          </span>
        )}
      </div>

      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => fmt(d, { month: "short", day: "numeric" })}
              tick={{ fill: "var(--ink-faint)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v: number) => compact.format(v)}
              tick={{ fill: "var(--ink-faint)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ stroke: "var(--ink-soft)", strokeDasharray: "4 4" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="glass-strong rounded-xl px-3 py-2 text-xs">
                    <p className="font-medium">{fmt(p.date, { weekday: "short", month: "short", day: "numeric" })}</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums">{money(p.base)}</p>
                    {p.top && <p className="text-ink-soft">Top: {p.top}</p>}
                  </div>
                );
              }}
            />
            <Area type="linear" dataKey="total" stroke="var(--accent)" strokeWidth={2} fill="url(#trend-fill)" activeDot={{ r: 4 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
