"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flame } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePlanner } from "@/store";
import { useDraft } from "@/store/hooks";
import { addDays, fmt, nowTime, todayISO } from "@/lib/date";
import { dayTotals, workoutBurn } from "@/lib/nutrition";
import type { ISODate, MealType, NutritionEntry } from "@/lib/types";
import { cn, pct } from "@/lib/utils";
import { Card, CardHeader, ProgressRing, RowMenu, Segmented, inputCls } from "@/components/ui";
import { Select } from "@/components/Select";

const MEAL_TYPES: MealType[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
const guessMeal = (): MealType => {
  const h = new Date().getHours();
  return h < 11 ? "Breakfast" : h < 16 ? "Lunch" : h < 18 ? "Snack" : "Dinner";
};

function GoalValue({ value, unit, label, onSave }: { value: number; unit: string; label: string; onSave: (n: number) => void }) {
  const [editing, setEditing] = useState(false);
  return editing ? (
    <input
      type="number"
      autoFocus
      defaultValue={value}
      aria-label={label}
      onBlur={(e) => {
        if (Number(e.target.value) > 0) onSave(Number(e.target.value));
        setEditing(false);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className={cn(inputCls, "h-7 w-20 px-2 text-xs")}
    />
  ) : (
    <button type="button" onClick={() => setEditing(true)} title={`Edit ${label.toLowerCase()}`} className="underline decoration-ink-faint underline-offset-2 hover:text-ink">
      {value} {unit}
    </button>
  );
}

export function NutritionCard({ date }: { date: ISODate }) {
  const entries = usePlanner((s) => s.nutritionLogs[date]);
  const calorieGoal = usePlanner((s) => s.settings.calorieGoal);
  const proteinGoal = usePlanner((s) => s.settings.proteinGoal);
  const setGoals = usePlanner((s) => s.setNutritionGoals);
  const add = usePlanner((s) => s.addNutrition);
  const del = usePlanner((s) => s.deleteNutrition);
  const workouts = usePlanner((s) => s.workouts);
  const types = usePlanner((s) => s.workoutTypes);
  const list = useMemo(() => [...(entries ?? [])].sort((a, b) => a.timestamp.localeCompare(b.timestamp)), [entries]);
  const t = dayTotals(list);
  const burn = workoutBurn(date, workouts, types);

  const [food, setFood] = useDraft("nutrition-food");
  const [qty, setQty] = useState("");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [meal, setMeal] = useState<MealType>(guessMeal);
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader title="Nutrition" meta={`${t.calories} kcal`} />
      <div className="space-y-3">
        <div className="flex items-center gap-4">
          <ProgressRing
            value={pct(t.calories, calorieGoal)}
            size={124}
            stroke={11}
            color={t.calories > calorieGoal ? "var(--danger)" : "var(--accent)"}
          >
            <span className="flex flex-col items-center leading-tight">
              <Flame size={15} className="text-accent" />
              <span className="text-2xl font-semibold tracking-tight">{t.calories}</span>
              <span className="text-[11px] font-normal text-ink-faint">Consumed</span>
            </span>
          </ProgressRing>
          <div className="min-w-0 flex-1 space-y-2.5 text-sm">
            <div>
              <p className="text-xs text-ink-faint">Remaining</p>
              <p className="text-xl font-semibold tabular-nums">{Math.max(0, calorieGoal - t.calories)}</p>
            </div>
            <div>
              <p className="text-xs text-ink-faint">Target</p>
              <p className="font-semibold tabular-nums">
                <GoalValue value={calorieGoal} unit="kcal" label="Calorie goal" onSave={(n) => setGoals({ calorieGoal: n })} />
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl px-3 py-2.5 tint-pill [--tint:var(--sage)]">
          <ProgressRing value={pct(t.protein, proteinGoal)} size={34} stroke={4} color="var(--sage)" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-soft">Protein</p>
            <p className="text-sm font-semibold tabular-nums">
              {t.protein}
              <span className="font-normal text-ink-faint">
                {" / "}
                <GoalValue value={proteinGoal} unit="g" label="Protein goal" onSave={(n) => setGoals({ proteinGoal: n })} />
              </span>
            </p>
          </div>
          <span className="text-sm font-semibold tabular-nums text-ink-soft">{pct(t.protein, proteinGoal)}%</span>
        </div>
        {burn > 0 && (
          <p className="flex items-center gap-1.5 rounded-xl bg-track/70 px-3 py-2 text-xs text-ink-soft">
            <Flame size={13} className="text-accent" /> Workout burn ~{burn} kcal - net {t.calories - burn} kcal
          </p>
        )}
      </div>

      <form
        className="mt-4 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!food.trim()) return;
          add(date, {
            food: food.trim(),
            quantity: qty.trim() || undefined,
            calories: Math.max(0, Number(kcal) || 0),
            protein: Math.max(0, Number(protein) || 0),
            mealType: meal,
            timestamp: nowTime(),
          });
          setFood("");
          setQty("");
          setKcal("");
          setProtein("");
        }}
      >
        <div className="flex gap-2">
          <input value={food} onChange={(e) => setFood(e.target.value)} placeholder="Food" aria-label="Food" className={inputCls} />
          <input value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" aria-label="Quantity" className={cn(inputCls, "w-20")} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" min="0" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="Calories (kcal)" aria-label="Calories" className={inputCls} />
          <input type="number" min="0" step="0.1" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="Protein (g)" aria-label="Protein grams" className={inputCls} />
        </div>
        <div className="flex gap-2">
          <Select ariaLabel="Meal" value={meal} onChange={setMeal} options={MEAL_TYPES.map((m) => ({ value: m, label: m }))} />
          <button type="submit" disabled={!food.trim()} className="h-10 shrink-0 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse transition disabled:opacity-40">
            Log food
          </button>
        </div>
      </form>

      <ul className="mt-3">
        <AnimatePresence initial={false}>
          {list.map((n) =>
            editingId === n.id ? (
              <EditRow key={n.id} date={date} entry={n} onDone={() => setEditingId(null)} />
            ) : (
              <motion.li
                key={n.id}
                layout
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2 border-b border-line py-2 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {n.food}
                    {n.quantity && <span className="text-ink-faint"> - {n.quantity}</span>}
                  </p>
                  <p className="text-[11px] text-ink-faint">{n.mealType}</p>
                </div>
                <span className="text-right text-xs tabular-nums">
                  <span className="block font-medium">{n.calories} kcal</span>
                  <span className="text-ink-faint">{n.protein} g</span>
                </span>
                <RowMenu
                  items={[
                    { label: "Edit", onClick: () => setEditingId(n.id) },
                    { label: "Delete", danger: true, onClick: () => del(date, n.id) },
                  ]}
                />
              </motion.li>
            ),
          )}
        </AnimatePresence>
      </ul>
      {list.length === 0 && <p className="mt-3 text-sm text-ink-faint">Nothing logged yet.</p>}
    </Card>
  );
}

function EditRow({ date, entry, onDone }: { date: ISODate; entry: NutritionEntry; onDone: () => void }) {
  const update = usePlanner((s) => s.updateNutrition);
  return (
    <li className="border-b border-line py-2 last:border-b-0">
      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const food = String(f.get("food")).trim();
          if (food)
            update(date, entry.id, {
              food,
              quantity: String(f.get("qty")).trim() || undefined,
              calories: Math.max(0, Number(f.get("kcal")) || 0),
              protein: Math.max(0, Number(f.get("protein")) || 0),
              mealType: f.get("meal") as MealType,
            });
          onDone();
        }}
      >
        <div className="flex gap-1.5">
          <input name="food" defaultValue={entry.food} autoFocus aria-label="Food" className={cn(inputCls, "h-8")} />
          <input name="qty" defaultValue={entry.quantity} placeholder="Qty" aria-label="Quantity" className={cn(inputCls, "h-8 w-20")} />
        </div>
        <div className="flex gap-1.5">
          <input name="kcal" type="number" defaultValue={entry.calories} aria-label="Calories" className={cn(inputCls, "h-8 w-20")} />
          <input name="protein" type="number" step="0.1" defaultValue={entry.protein} aria-label="Protein grams" className={cn(inputCls, "h-8 w-20")} />
          <Select name="meal" ariaLabel="Meal" defaultValue={entry.mealType} className="h-8" options={MEAL_TYPES.map((m) => ({ value: m, label: m }))} />
          <button type="submit" className="h-8 shrink-0 rounded-lg bg-inverse px-2.5 text-xs font-semibold text-on-inverse">
            Save
          </button>
        </div>
      </form>
    </li>
  );
}

// Self-care: intake vs estimated workout burn over time
export function NutritionAnalytics() {
  const logs = usePlanner((s) => s.nutritionLogs);
  const workouts = usePlanner((s) => s.workouts);
  const types = usePlanner((s) => s.workoutTypes);
  const calorieGoal = usePlanner((s) => s.settings.calorieGoal);
  const proteinGoal = usePlanner((s) => s.settings.proteinGoal);
  const [days, setDays] = useState<"7D" | "14D" | "30D">("14D");

  const data = useMemo(() => {
    const n = Number(days.replace("D", ""));
    const today = todayISO();
    return Array.from({ length: n }, (_, i) => {
      const date = addDays(today, i - (n - 1));
      const t = dayTotals(logs[date]);
      return { date, calories: t.calories, protein: t.protein, burn: workoutBurn(date, workouts, types) };
    });
  }, [days, logs, workouts, types]);

  const logged = data.filter((d) => d.calories > 0);
  const avg = (k: "calories" | "protein" | "burn") => (logged.length ? Math.round(logged.reduce((a, d) => a + d[k], 0) / logged.length) : 0);
  const stats = [
    { label: "Avg calories", value: `${avg("calories")} kcal`, sub: `Goal ${calorieGoal}` },
    { label: "Avg protein", value: `${avg("protein")} g`, sub: `Goal ${proteinGoal} g` },
    { label: "Avg workout burn", value: `${Math.round(data.reduce((a, d) => a + d.burn, 0) / data.length)} kcal`, sub: "From Fitness" },
    { label: "Days logged", value: `${logged.length}/${data.length}`, sub: "With food entries" },
  ];

  return (
    <Card>
      <CardHeader title="Nutrition & calories" action={<Segmented value={days} options={["7D", "14D", "30D"] as const} onChange={setDays} />} />
      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="glass-strong rounded-2xl p-3">
            <p className="text-xs text-ink-soft">{s.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{s.value}</p>
            <p className="text-[11px] text-ink-faint">{s.sub}</p>
          </div>
        ))}
      </div>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 6, right: 4, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={(d: string) => fmt(d, { month: "short", day: "numeric" })} tick={{ fill: "var(--ink-faint)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis yAxisId="kcal" tick={{ fill: "var(--ink-faint)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
            <YAxis yAxisId="g" orientation="right" tick={{ fill: "var(--ink-faint)", fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
            <Tooltip
              cursor={{ fill: "var(--track)" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="glass-strong space-y-0.5 rounded-xl px-3 py-2 text-xs">
                    <p className="font-medium">{fmt(p.date, { weekday: "short", month: "short", day: "numeric" })}</p>
                    <p>Intake {p.calories} kcal</p>
                    <p>Protein {p.protein} g</p>
                    <p className="text-ink-soft">Workout burn ~{p.burn} kcal</p>
                    {p.calories > 0 && <p className="text-ink-soft">Net {p.calories - p.burn} kcal</p>}
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12, color: "var(--ink-soft)" }} />
            <Bar yAxisId="kcal" dataKey="calories" name="Calories (kcal)" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={22} />
            <Bar yAxisId="kcal" dataKey="burn" name="Workout burn (kcal)" fill="var(--sky)" radius={[6, 6, 0, 0]} maxBarSize={22} />
            <Line yAxisId="g" type="monotone" dataKey="protein" name="Protein (g)" stroke="var(--sage)" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

// Fitness: today's fuel vs burn, linking the two tabs
export function FuelCard({ date }: { date: ISODate }) {
  const entries = usePlanner((s) => s.nutritionLogs[date]);
  const workouts = usePlanner((s) => s.workouts);
  const types = usePlanner((s) => s.workoutTypes);
  const calorieGoal = usePlanner((s) => s.settings.calorieGoal);
  const proteinGoal = usePlanner((s) => s.settings.proteinGoal);
  const t = dayTotals(entries);
  const burn = workoutBurn(date, workouts, types);
  const rows = [
    { label: "Eaten", value: `${t.calories} kcal`, sub: `of ${calorieGoal}` },
    { label: "Protein", value: `${t.protein} g`, sub: `of ${proteinGoal} g` },
    { label: "Workout burn", value: `~${burn} kcal`, sub: "done workouts" },
    { label: "Net", value: `${t.calories - burn} kcal`, sub: "eaten - burn" },
  ];
  return (
    <Card>
      <CardHeader title="Fuel" meta={date === todayISO() ? "Today" : fmt(date, { weekday: "short", month: "short", day: "numeric" })} />
      <div className="grid grid-cols-2 gap-2">
        {rows.map((r) => (
          <div key={r.label} className="rounded-2xl bg-track/60 p-3">
            <p className="text-xs text-ink-soft">{r.label}</p>
            <p className="mt-0.5 font-semibold tabular-nums">{r.value}</p>
            <p className="text-[11px] text-ink-faint">{r.sub}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-faint">Log food on Today. Burn is estimated from completed workouts.</p>
    </Card>
  );
}
