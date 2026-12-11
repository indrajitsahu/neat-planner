"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Minus, Plus, Trash2 } from "lucide-react";
import { usePlanner } from "@/store";
import {
  addDays,
  addMonths,
  fmt,
  formatTime,
  monthGrid,
  startOfMonth,
  startOfWeek,
  todayISO,
  weekDays,
  weekRangeLabel,
} from "@/lib/date";
import type { ISODate, Workout } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GoalCelebration, MomentumChart, WeeklyPlan, useStreaks, weekdayIndex } from "./Momentum";
import { FuelCard } from "@/features/nutrition/Nutrition";
import { ReminderBell } from "@/features/reminders/Reminders";
import {
  Card,
  CardHeader,
  CheckCircle,
  Chip,
  DateNav,
  Field,
  IconButton,
  Modal,
  PrimaryButton,
  RowMenu,
  Strike,
  inputCls,
} from "@/components/ui";

const fmtDuration = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60 ? `${min % 60}m` : ""}`.trim());

type DayStatus = "done" | "planned" | "missed" | "none";
const statusOf = (list: Workout[], date: ISODate, today: ISODate): DayStatus =>
  list.length === 0 ? "none" : list.some((w) => w.done) ? "done" : date >= today ? "planned" : "missed";

interface WorkoutDraft {
  open: boolean;
  date: ISODate;
  editing?: Workout;
}

export function FitnessView() {
  const date = usePlanner((s) => s.selectedDate);
  const setDate = usePlanner((s) => s.setSelectedDate);
  const [draft, setDraft] = useState<WorkoutDraft>({ open: false, date });
  const [typesOpen, setTypesOpen] = useState(false);
  const today = todayISO();
  const openAdd = (d: ISODate) => setDraft({ open: true, date: d });
  const openEdit = (w: Workout) => setDraft({ open: true, date: w.date, editing: w });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <DateNav
          label={weekRangeLabel(date)}
          onPrev={() => setDate(addDays(date, -7))}
          onNext={() => setDate(addDays(date, 7))}
          onToday={() => setDate(today)}
          todayLabel="This week"
          isToday={startOfWeek(date) === startOfWeek(today)}
        />
        <IconButton className="ml-auto size-10" aria-label="Add workout" onClick={() => openAdd(date)}>
          <Plus size={18} />
        </IconButton>
      </div>

      <GoalCelebration />
      <KpiBanner date={date} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.7fr_1fr] [&>*]:min-w-0">
        <WorkoutLog date={date} onAdd={openAdd} onEdit={openEdit} onEditTypes={() => setTypesOpen(true)} />
        <div className="space-y-4">
          <TodaysWorkouts date={date} onAdd={() => openAdd(date)} />
          <TrainingDays date={date} />
        </div>
      </div>
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1fr_1.7fr] [&>*]:min-w-0">
        <div className="space-y-4">
          <WeeklyPlan date={date} />
          <FuelCard date={date} />
        </div>
        <MomentumChart />
      </div>

      <Modal open={draft.open} onClose={() => setDraft((d) => ({ ...d, open: false }))} title={draft.editing ? "Edit workout" : "Add workout"}>
        <WorkoutForm draft={draft} onDone={() => setDraft((d) => ({ ...d, open: false }))} />
      </Modal>
      <Modal open={typesOpen} onClose={() => setTypesOpen(false)} title="Workout types">
        <TypesEditor />
      </Modal>
    </div>
  );
}

function KpiBanner({ date }: { date: ISODate }) {
  const workouts = usePlanner((s) => s.workouts);
  const goal = usePlanner((s) => s.settings.fitnessWeeklyGoal);
  const setGoal = usePlanner((s) => s.setFitnessGoal);
  const steps = usePlanner((s) => s.stepsLog[date]);
  const setSteps = usePlanner((s) => s.setSteps);
  const [editingSteps, setEditingSteps] = useState(false);

  const stats = useMemo(() => {
    const days = weekDays(date);
    const week = workouts.filter((w) => w.date >= days[0] && w.date <= days[6]);
    const done = week.filter((w) => w.done);
    const activeDays = new Set(done.map((w) => w.date)).size;
    const minutes = done.reduce((a, w) => a + w.durationMin, 0);
    return { planned: week.length, done: done.length, activeDays, minutes };
  }, [workouts, date]);
  const streak = useStreaks();
  const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

  const metrics = [
    { label: "Current streak", value: days(streak.current) },
    { label: "Best streak", value: days(streak.best) },
    { label: "Total time", value: stats.minutes ? fmtDuration(stats.minutes) : "-" },
    { label: "Active days", value: `${stats.activeDays}/7` },
  ];

  return (
    <Card className="grid gap-5 md:grid-cols-[auto_1fr] md:items-center md:gap-10">
      <div>
        <p className="text-sm text-ink-soft">Workouts this week</p>
        <p className="mt-1 text-6xl font-semibold tracking-tight tabular-nums">
          {stats.done}
          <span className="text-2xl text-ink-faint">/{goal}</span>
        </p>
        <div className="mt-2 flex items-center gap-1.5 text-sm">
          <span className="underline decoration-ink-faint underline-offset-4">Goal: {goal} a week</span>
          <IconButton variant="ghost" className="size-6" aria-label="Lower weekly goal" onClick={() => setGoal(goal - 1)}>
            <Minus size={12} />
          </IconButton>
          <IconButton variant="ghost" className="size-6" aria-label="Raise weekly goal" onClick={() => setGoal(goal + 1)}>
            <Plus size={12} />
          </IconButton>
        </div>
        <p className="mt-1 text-xs text-ink-faint">
          Planned: {stats.done}/{stats.planned} done
        </p>
      </div>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {metrics.map((m) => (
            <div key={m.label} className="glass-strong rounded-2xl p-3">
              <p className="text-xs text-ink-soft">{m.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{m.value}</p>
            </div>
          ))}
          <div className="glass-strong rounded-2xl p-3">
            <p className="text-xs text-ink-soft">Steps {date === todayISO() ? "today" : fmt(date, { weekday: "short" })}</p>
            {editingSteps ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = String(new FormData(e.currentTarget).get("steps")).trim();
                  setSteps(date, v ? Math.max(0, Number(v)) : undefined);
                  setEditingSteps(false);
                }}
              >
                <input
                  name="steps"
                  type="number"
                  min={0}
                  defaultValue={steps ?? ""}
                  autoFocus
                  onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                  className={cn(inputCls, "mt-1 h-8")}
                  aria-label="Steps"
                />
              </form>
            ) : (
              <button type="button" onClick={() => setEditingSteps(true)} className="mt-1 text-lg font-semibold tabular-nums hover:underline" title="Edit steps">
                {steps !== undefined ? steps.toLocaleString() : "-"}
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-ink-faint">Tap + on a day to add a workout, or tick one from your plans.</p>
      </div>
    </Card>
  );
}

function WorkoutLog({
  date,
  onAdd,
  onEdit,
  onEditTypes,
}: {
  date: ISODate;
  onAdd: (d: ISODate) => void;
  onEdit: (w: Workout) => void;
  onEditTypes: () => void;
}) {
  const workouts = usePlanner((s) => s.workouts);
  const types = usePlanner((s) => s.workoutTypes);
  const toggle = usePlanner((s) => s.toggleWorkout);
  const del = usePlanner((s) => s.deleteWorkout);
  const today = todayISO();
  const days = weekDays(date);
  const active = days.filter((d) => workouts.some((w) => w.date === d && w.done)).length;
  const typeOf = (id: string) => types.find((t) => t.id === id);

  return (
    <Card>
      <CardHeader
        title="Workout log"
        meta={`${active}/7 active days`}
        action={
          <button type="button" onClick={onEditTypes} className="glass-strong rounded-full px-3 py-1.5 text-xs font-medium">
            Edit types
          </button>
        }
      />
      <div className="grid grid-cols-[52px_1fr_28px_28px_28px] items-center gap-x-2 border-b border-line pb-2 text-[10px] font-medium uppercase tracking-wider text-ink-faint sm:grid-cols-[52px_1fr_70px_60px_1fr_28px_28px_28px]">
        <span />
        <span>Activity</span>
        <span className="hidden sm:block">Time</span>
        <span className="hidden sm:block">Length</span>
        <span className="hidden sm:block">Notes</span>
        <span className="text-center">Done</span>
        <span />
        <span />
      </div>
      <ul>
        {days.map((d) => {
          const list = workouts.filter((w) => w.date === d).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
          return (
            <li key={d} className="flex gap-2 border-b border-line py-2.5 last:border-b-0">
              <div className="w-[52px] shrink-0">
                <span
                  className={cn(
                    "inline-flex flex-col items-center rounded-xl px-2 py-1 text-xs leading-tight",
                    d === date ? "bg-inverse text-on-inverse" : d === today ? "bg-track" : "",
                  )}
                >
                  <span className="font-semibold">{fmt(d, { weekday: "short" })}</span>
                  <span className="opacity-70">{fmt(d, { day: "numeric" })}</span>
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                {list.length === 0 && (
                  <div className="flex h-9 items-center justify-between text-sm text-ink-faint">
                    Rest
                    <AddBtn onClick={() => onAdd(d)} />
                  </div>
                )}
                {list.map((w, i) => {
                  const t = typeOf(w.typeId);
                  const status = w.done ? "Done" : d < today ? "Missed" : "Planned";
                  return (
                    <div
                      key={w.id}
                      className="grid grid-cols-[1fr_28px_28px_28px] items-center gap-x-2 text-sm sm:grid-cols-[1fr_70px_60px_1fr_28px_28px_28px]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: t?.color ?? "var(--ink-faint)" }} />
                        <span className="min-w-0">
                          <Strike on={w.done}>
                            <span className="block truncate">{t?.name ?? "Workout"}</span>
                          </Strike>
                          <span className={cn("text-[11px]", status === "Missed" ? "text-danger" : "text-ink-faint")}>{status}</span>
                          <span className="text-[11px] text-ink-faint sm:hidden">
                            {" "}
                            - {formatTime(w.time) || "Any time"} - {w.durationMin} min
                          </span>
                        </span>
                      </div>
                      <span className="hidden text-xs tabular-nums text-ink-soft sm:block">{formatTime(w.time) || "-"}</span>
                      <span className="hidden text-xs tabular-nums text-ink-soft sm:block">{w.durationMin} min</span>
                      <span className="hidden truncate text-xs text-ink-faint sm:block">{w.notes}</span>
                      <CheckCircle size={22} state={w.done ? "done" : "empty"} label={`Mark ${t?.name ?? "workout"} done`} onClick={() => toggle(w.id)} />
                      <ReminderBell tab="fitness" itemId={w.id} title={t?.name ?? "Workout"} />
                      <RowMenu
                        items={[
                          { label: "Edit", onClick: () => onEdit(w) },
                          { label: "Delete", danger: true, onClick: () => del(w.id) },
                        ]}
                      />
                      {i === list.length - 1 ? <AddBtn onClick={() => onAdd(d)} /> : <span />}
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function AddBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Add workout to this day"
      className="grid size-7 place-items-center rounded-full text-ink-faint transition hover:bg-track hover:text-ink"
    >
      <Plus size={15} />
    </button>
  );
}

function TodaysWorkouts({ date, onAdd }: { date: ISODate; onAdd: () => void }) {
  const workouts = usePlanner((s) => s.workouts);
  const types = usePlanner((s) => s.workoutTypes);
  const toggle = usePlanner((s) => s.toggleWorkout);
  const plan = usePlanner((s) => s.settings.fitnessPlan[weekdayIndex(date)]);
  const list = workouts.filter((w) => w.date === date).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  return (
    <motion.div key={date} initial={{ scale: 0.98, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25 }}>
    <Card className="ring-2 ring-accent/30">
      <CardHeader
        title={date === todayISO() ? "Today's workouts" : `${fmt(date, { weekday: "long", month: "short", day: "numeric" })}`}
        meta={`${list.filter((w) => w.done).length}/${list.length} done`}
      />
      <p className="mb-3 rounded-xl bg-track/70 px-3 py-2 text-sm">
        <span className="text-ink-soft">Plan: </span>
        {plan || "Rest"}
      </p>
      {list.length === 0 ? (
        <button type="button" onClick={onAdd} className="text-sm text-ink-faint hover:text-ink">
          Rest day. Tap to add a workout.
        </button>
      ) : (
        <ul className="space-y-2">
          {list.map((w) => {
            const t = types.find((x) => x.id === w.typeId);
            return (
              <li key={w.id} className="flex items-center gap-3">
                <CheckCircle state={w.done ? "done" : "empty"} label={`Mark ${t?.name} done`} onClick={() => toggle(w.id)} />
                <span className="text-xs tabular-nums text-ink-soft">{formatTime(w.time)}</span>
                <span className="size-1.5 rounded-full" style={{ background: t?.color }} />
                <span className="text-sm">
                  <Strike on={w.done}>{t?.name ?? "Workout"}</Strike>
                </span>
                <span className="ml-auto text-xs text-ink-faint">{w.durationMin} min</span>
              </li>
            );
          })}
        </ul>
      )}
      {list.some((w) => w.notes) && (
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs text-ink-soft">
          {list.filter((w) => w.notes).map((w) => (
            <li key={w.id}>{w.notes}</li>
          ))}
        </ul>
      )}
    </Card>
    </motion.div>
  );
}

function TrainingDays({ date }: { date: ISODate }) {
  const workouts = usePlanner((s) => s.workouts);
  const setDate = usePlanner((s) => s.setSelectedDate);
  const today = todayISO();
  const month = startOfMonth(date);
  const prefix = month.slice(0, 7);
  const grid = monthGrid(month);

  const monthDone = workouts.filter((w) => w.done && w.date.startsWith(prefix));
  const lastMonthDone = workouts.filter((w) => w.done && w.date.startsWith(addMonths(month, -1).slice(0, 7))).length;
  const minutes = monthDone.reduce((a, w) => a + w.durationMin, 0);
  const diff = monthDone.length - lastMonthDone;

  return (
    <section className="relative rounded-[24px] bg-inverse p-5 text-on-inverse shadow-xl hover:z-10 sm:p-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[17px] font-semibold">Training days</h2>
        <span className="text-xs opacity-60">{fmt(month, { month: "long" })}</span>
      </div>
      <p className="mb-4 flex items-baseline gap-2">
        <span className="text-5xl font-semibold leading-none tracking-tight tabular-nums">{new Set(monthDone.map((w) => w.date)).size}</span>
        <span className="text-sm opacity-60">Days</span>
      </p>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] opacity-50">
        {grid.slice(0, 7).map((d) => (
          <span key={d}>{fmt(d, { weekday: "short" }).slice(0, 2)}</span>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1.5">
        {grid.map((d) => {
          if (!d.startsWith(prefix)) return <span key={d} />;
          const status = statusOf(workouts.filter((w) => w.date === d), d, today);
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDate(d)}
              title={status === "none" ? "No workout" : status[0].toUpperCase() + status.slice(1)}
              className={cn(
                "mx-auto grid aspect-square w-full max-w-9 place-items-center rounded-full text-[11px] font-medium tabular-nums transition hover:scale-105",
                status === "done" && "bg-sage text-inverse",
                status === "planned" && "border border-on-inverse/60",
                status === "missed" && "border border-dashed border-danger text-danger",
                status === "none" && "bg-on-inverse/[0.08] text-on-inverse/60",
                d === date && "ring-2 ring-on-inverse ring-offset-2 ring-offset-inverse",
              )}
            >
              {fmt(d, { day: "numeric" })}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-[11px] opacity-70">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-sage" /> Done
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border border-on-inverse/60" /> Planned
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border border-dashed border-danger" /> Missed
        </span>
      </div>
      <p className="mt-3 border-t border-on-inverse/10 pt-3 text-xs">
        {monthDone.length} workouts - {minutes ? fmtDuration(minutes) : "0m"} - {diff >= 0 ? "+" : ""}
        {diff} vs last month
      </p>
    </section>
  );
}

function WorkoutForm({ draft, onDone }: { draft: WorkoutDraft; onDone: () => void }) {
  const types = usePlanner((s) => s.workoutTypes);
  const add = usePlanner((s) => s.addWorkout);
  const update = usePlanner((s) => s.updateWorkout);
  const w = draft.editing;
  const [typeId, setTypeId] = useState(w?.typeId ?? types[0]?.id ?? "");
  const [date, setDate] = useState(w?.date ?? draft.date);
  const [time, setTime] = useState(w?.time ?? "07:00");
  const [duration, setDuration] = useState(w?.durationMin ?? 30);
  const [notes, setNotes] = useState(w?.notes ?? "");
  const [done, setDone] = useState(w?.done ?? false);

  if (types.length === 0) return <p className="text-sm text-ink-soft">Add a workout type first (Edit types).</p>;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = { typeId, date, time: time || undefined, durationMin: Math.max(1, duration), notes: notes.trim() || undefined, done };
        if (w) update(w.id, data);
        else add(data);
        onDone();
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        {types.map((t) => (
          <Chip key={t.id} color={t.color} active={typeId === t.id} onClick={() => setTypeId(t.id)}>
            {t.name}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={inputCls} />
        </Field>
        <Field label="Time">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Minutes">
          <input type="number" min={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={inputCls} />
        </Field>
      </div>
      <Field label="Notes">
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className={inputCls} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} className="size-4 accent-[var(--sage)]" />
        Already done
      </label>
      <PrimaryButton type="submit">{w ? "Save changes" : "Add workout"}</PrimaryButton>
    </form>
  );
}

const TYPE_COLORS = ["#9db89a", "#d98c5f", "#8fa9c8", "#d9a0a8", "#e0a25e", "#a8a29a"];

function TypesEditor() {
  const types = usePlanner((s) => s.workoutTypes);
  const workouts = usePlanner((s) => s.workouts);
  const add = usePlanner((s) => s.addWorkoutType);
  const update = usePlanner((s) => s.updateWorkoutType);
  const del = usePlanner((s) => s.deleteWorkoutType);
  const [name, setName] = useState("");

  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {types.map((t) => {
          const used = workouts.filter((w) => w.typeId === t.id).length;
          return (
            <li key={t.id} className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Change colour"
                onClick={() => update(t.id, { color: TYPE_COLORS[(TYPE_COLORS.indexOf(t.color) + 1) % TYPE_COLORS.length] })}
                className="size-6 shrink-0 rounded-full"
                style={{ background: t.color }}
              />
              <input
                defaultValue={t.name}
                onBlur={(e) => e.target.value.trim() && update(t.id, { name: e.target.value.trim() })}
                className={cn(inputCls, "h-9")}
                aria-label="Type name"
              />
              <IconButton
                variant="ghost"
                aria-label={`Delete ${t.name}`}
                title={used ? `Also deletes ${used} logged workout${used === 1 ? "" : "s"}` : "Delete"}
                onClick={() => (used === 0 || window.confirm(`Delete ${t.name} and its ${used} workouts?`)) && del(t.id)}
              >
                <Trash2 size={14} />
              </IconButton>
            </li>
          );
        })}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          add({ name: name.trim(), color: TYPE_COLORS[types.length % TYPE_COLORS.length] });
          setName("");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New type, e.g. Pilates" className={inputCls} />
        <button type="submit" className="h-10 shrink-0 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse">
          Add
        </button>
      </form>
      <p className="text-xs text-ink-faint">Tap a colour dot to cycle its colour.</p>
    </div>
  );
}
