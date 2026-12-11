"use client";

import { useTravelCloud } from "@/features/travel/cloud";
import { onDate } from "@/lib/tasks";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ListChecks, Plus, Trash2, Bell, Plane } from "lucide-react";
import { TaskRow } from "@/features/work/WorkView";
import { usePlanner } from "@/store";
import { addMonths, fmt, formatTime, monthGrid, startOfMonth, todayISO } from "@/lib/date";
import { averageMood } from "@/lib/mood";
import type { CalendarEvent, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ReminderBell, TickButton } from "@/features/reminders/Reminders";
import { Card, CardHeader, DateNav, Field, IconButton, Modal, PrimaryButton, inputCls } from "@/components/ui";

const EVENT_COLORS = ["#a8a29a", "#e0a25e", "#86ad83", "#7fa0c4", "#d98ca0"];
// Trip plans (local and shared) shown read-only alongside events
function useTripEvents(): CalendarEvent[] {
  const plans = usePlanner((s) => s.tripPlans);
  const cloud = useTravelCloud((s) => s.trips);
  return useMemo(
    () =>
      [...plans, ...cloud.flatMap((b) => b.plans)].map((p) => ({ id: `trip-${p.id}`, title: p.title, date: p.date, time: p.time, note: p.location, color: "#38bdf8" })),
    [plans, cloud],
  );
}

const byDateTime = (a: CalendarEvent, b: CalendarEvent) =>
  (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""));

export function CalendarView() {
  const selected = usePlanner((s) => s.selectedDate);
  const setSelected = usePlanner((s) => s.setSelectedDate);
  const events = usePlanner((s) => s.events);
  const moodLogs = usePlanner((s) => s.moodLogs);
  const tasks = usePlanner((s) => s.tasks);
  const [month, setMonth] = useState(startOfMonth(selected));
  const [dayOpen, setDayOpen] = useState(false);
  const [tasksDay, setTasksDay] = useState<ISODate | null>(null);
  const tasksByDay = useMemo(() => {
    const m = new Map<ISODate, { total: number; done: number }>();
    for (const t of tasks) {
      const c = m.get(t.date) ?? { total: 0, done: 0 };
      m.set(t.date, { total: c.total + 1, done: c.done + (t.done ? 1 : 0) });
    }
    return m;
  }, [tasks]);
  const today = todayISO();

  const grid = useMemo(() => monthGrid(month), [month]);
  const tripEvents = useTripEvents();
  const byDay = useMemo(() => {
    const m = new Map<ISODate, CalendarEvent[]>();
    for (const e of [...events, ...tripEvents].sort(byDateTime)) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events, tripEvents]);
  const monthEvents = events.filter((e) => e.date.startsWith(month.slice(0, 7))).sort(byDateTime);

  const openDay = (d: ISODate) => {
    setSelected(d);
    setDayOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <DateNav
          label={fmt(month, { month: "long", year: "numeric" })}
          onPrev={() => setMonth(addMonths(month, -1))}
          onNext={() => setMonth(addMonths(month, 1))}
          onToday={() => setMonth(startOfMonth(today))}
          todayLabel="This month"
          isToday={month === startOfMonth(today)}
        />
        <IconButton className="ml-auto size-10" aria-label="Add event" onClick={() => openDay(selected)}>
          <Plus size={18} />
        </IconButton>
      </div>

      <Card className="p-3 sm:p-4">
        <div className="mb-2 grid grid-cols-7 text-center text-xs text-ink-soft">
          {grid.slice(0, 7).map((d) => (
            <span key={d}>{fmt(d, { weekday: "short" })}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {grid.map((d) => {
            const inMonth = d.startsWith(month.slice(0, 7));
            const list = byDay.get(d) ?? [];
            const mood = averageMood(moodLogs[d]);
            const moodCount = moodLogs[d]?.length ?? 0;
            const dayTasks = tasksByDay.get(d);
            return (
              <div
                key={d}
                className={cn(
                  "flex min-h-16 flex-col rounded-2xl transition hover:bg-glass-strong sm:min-h-24",
                  inMonth ? "bg-glass" : "opacity-45",
                  d === selected && "ring-2 ring-ink/15",
                )}
              >
              <button
                type="button"
                onClick={() => openDay(d)}
                aria-label={fmt(d, { weekday: "long", month: "long", day: "numeric" })}
                className="flex flex-1 flex-col gap-1 p-1.5 text-left sm:p-2"
              >
                <span className="flex items-center justify-between">
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-xs font-medium tabular-nums",
                      d === today && "bg-inverse text-on-inverse",
                    )}
                  >
                    {fmt(d, { day: "numeric" })}
                  </span>
                  {mood && (
                    <span
                      className="size-2 rounded-full"
                      style={{ background: mood.color }}
                      title={`Mood: ${mood.level} (${moodCount} log${moodCount === 1 ? "" : "s"})`}
                    />
                  )}
                </span>
                {list.slice(0, 2).map((e) => (
                  <span
                    key={e.id}
                    className="hidden truncate rounded-md bg-track py-0.5 pl-1.5 pr-1 text-[11px] sm:block"
                    style={{ borderLeft: `2px solid ${e.color ?? EVENT_COLORS[0]}` }}
                  >
                    {e.title}
                    {e.time && ` at ${formatTime(e.time)}`}
                  </span>
                ))}
                {list.length > 0 && (
                  <span className="flex gap-0.5 sm:hidden">
                    {list.slice(0, 3).map((e) => (
                      <span key={e.id} className="size-1.5 rounded-full" style={{ background: e.color ?? EVENT_COLORS[0] }} />
                    ))}
                  </span>
                )}
                {list.length > 2 && <span className="hidden text-[10px] text-ink-faint sm:block">+{list.length - 2} more</span>}
              </button>
              {dayTasks && (
                <button
                  type="button"
                  onClick={() => setTasksDay(d)}
                  aria-label={`${dayTasks.done} of ${dayTasks.total} tasks done. Open tasks`}
                  className={cn(
                    "mx-1 mb-1 flex items-center justify-center gap-1 rounded-lg px-1 py-0.5 text-[10px] font-medium transition sm:mx-1.5 sm:mb-1.5 sm:justify-start sm:text-[11px]",
                    dayTasks.done === dayTasks.total ? "bg-sage/20 text-sage" : "bg-track text-ink-soft hover:text-ink",
                  )}
                >
                  <ListChecks size={11} className="shrink-0" />
                  <span className="tabular-nums">
                    {dayTasks.done}/{dayTasks.total}
                  </span>
                  <span className="hidden sm:inline">task{dayTasks.total === 1 ? "" : "s"}</span>
                </button>
              )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardHeader title="This month's highlights" meta={monthEvents.length} />
        {monthEvents.length === 0 ? (
          <p className="text-sm text-ink-faint">No events this month. Tap a day to add one.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {monthEvents.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => openDay(e.date)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-track/60 p-2.5 text-left transition hover:bg-track"
                >
                  <span className="w-10 text-center">
                    <span className="block text-[10px] uppercase text-ink-faint">{fmt(e.date, { weekday: "short" })}</span>
                    <span className="block font-semibold">{fmt(e.date, { day: "numeric" })}</span>
                  </span>
                  <span className="h-8 w-0.5 rounded-full" style={{ background: e.color ?? EVENT_COLORS[0] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{e.title}</span>
                    {e.time && <span className="text-xs text-ink-faint">{formatTime(e.time)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={tasksDay !== null}
        onClose={() => setTasksDay(null)}
        title={tasksDay ? `Tasks - ${fmt(tasksDay, { weekday: "long", month: "short", day: "numeric" })}` : ""}
        width="max-w-lg"
      >
        {tasksDay && <DayTasks date={tasksDay} />}
      </Modal>
      <Modal open={dayOpen} onClose={() => setDayOpen(false)} title={fmt(selected, { weekday: "long", month: "short", day: "numeric" })}>
        <DayDetail date={selected} />
      </Modal>
    </div>
  );
}

function DayDetail({ date }: { date: ISODate }) {
  const events = usePlanner((s) => s.events);
  const tasks = usePlanner((s) => s.tasks);
  const workouts = usePlanner((s) => s.workouts);
  const addEvent = usePlanner((s) => s.addEvent);
  const deleteEvent = usePlanner((s) => s.deleteEvent);
  const list = events.filter((e) => e.date === date).sort(byDateTime);
  const travel = useTripEvents().filter((e) => e.date === date);
  const taskCount = tasks.filter((t) => onDate(t, date)).length;
  const workoutCount = workouts.filter((w) => w.date === date).length;

  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [color, setColor] = useState(EVENT_COLORS[0]);
  const addReminder = usePlanner((s) => s.addReminder);
  const reminders = usePlanner((s) => s.reminders);
  const dayReminders = reminders.filter((r) => r.triggerAt?.startsWith(date) && !r.sourceItemId && !r.doneOn);
  const [remText, setRemText] = useState("");
  const [remTime, setRemTime] = useState("09:00");

  return (
    <div className="space-y-5">
      <ul className="space-y-2">
        {list.length === 0 && travel.length === 0 && <li className="text-sm text-ink-faint">No events on this day.</li>}
        {travel.map((e) => (
          <li key={e.id}>
            <Link href="/travel" className="flex items-center gap-3 rounded-2xl p-3 tint-pill [--tint:#38bdf8]">
              <Plane size={15} className="shrink-0 text-[#0ea5e9]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{e.title}</p>
                <p className="text-xs text-ink-faint">
                  {e.time ? formatTime(e.time) : "Any time"}
                  {e.note && ` - ${e.note}`} - Travel
                </p>
              </div>
            </Link>
          </li>
        ))}
        {list.map((e) => (
          <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-track/60 p-3">
            <span className="h-8 w-1 rounded-full" style={{ background: e.color ?? EVENT_COLORS[0] }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{e.title}</p>
              <p className="text-xs text-ink-faint">
                {e.time ? formatTime(e.time) : "All day"}
                {e.note && ` - ${e.note}`}
              </p>
            </div>
            <ReminderBell tab="calendar" itemId={e.id} title={e.title} />
            <IconButton variant="ghost" aria-label={`Delete ${e.title}`} onClick={() => deleteEvent(e.id)}>
              <Trash2 size={14} />
            </IconButton>
          </li>
        ))}
      </ul>

      <form
        className="space-y-3 border-t border-line pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          addEvent({ title: title.trim(), date, time: time || undefined, note: note.trim() || undefined, color });
          setTitle("");
          setTime("");
          setNote("");
        }}
      >
        <p className="text-sm font-semibold">Add event</p>
        <div className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event title" aria-label="Event title" className={inputCls} />
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time (optional)" className={cn(inputCls, "w-36")} />
        </div>
        <Field label="Note">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" className={inputCls} />
        </Field>
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-soft">Colour</span>
          {EVENT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={cn("size-6 rounded-full transition", color === c && "ring-2 ring-ink/40 ring-offset-2 ring-offset-[var(--glass-strong)]")}
              style={{ background: c }}
            />
          ))}
        </div>
        <PrimaryButton type="submit" disabled={!title.trim()}>
          Add event
        </PrimaryButton>
      </form>

      <form
        className="space-y-2 border-t border-line pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!remText.trim() || !remTime) return;
          addReminder(remText.trim(), date, `${date}T${remTime}`, "calendar");
          setRemText("");
        }}
      >
        <p className="text-sm font-semibold">Add reminder</p>
        {dayReminders.map((r) => (
          <p key={r.id} className="flex items-center gap-2 text-xs text-ink-soft">
            <Bell size={12} className="text-accent" /> {formatTime(r.triggerAt!.slice(11))} - {r.text}
          </p>
        ))}
        <div className="flex gap-2">
          <input value={remText} onChange={(e) => setRemText(e.target.value)} placeholder="Remind me to..." aria-label="Reminder" className={inputCls} />
          <input type="time" value={remTime} onChange={(e) => setRemTime(e.target.value)} aria-label="Reminder time" className={cn(inputCls, "w-36")} />
          <TickButton disabled={!remText.trim()} label="Save reminder" />
        </div>
      </form>

      {(taskCount > 0 || workoutCount > 0) && (
        <p className="text-xs text-ink-soft">
          Also this day: {taskCount} task{taskCount === 1 ? "" : "s"}, {workoutCount} workout{workoutCount === 1 ? "" : "s"}.{" "}
          <Link href="/today" className="underline underline-offset-2">
            Open in Today
          </Link>
        </p>
      )}
    </div>
  );
}

function DayTasks({ date }: { date: ISODate }) {
  const tasks = usePlanner((s) => s.tasks);
  const list = tasks.filter((t) => onDate(t, date)).sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99") || a.createdAt - b.createdAt);
  return (
    <div className="space-y-3">
      {list.length === 0 ? (
        <p className="text-sm text-ink-faint">No tasks left on this day.</p>
      ) : (
        <ul>
          <AnimatePresence initial={false}>
            {list.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </AnimatePresence>
        </ul>
      )}
      <Link href="/work" onClick={() => usePlanner.getState().setSelectedDate(date)} className="inline-block text-xs text-ink-soft underline underline-offset-2">
        Open in Work
      </Link>
    </div>
  );
}
