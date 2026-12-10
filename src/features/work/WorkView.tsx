"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Plus } from "lucide-react";
import { usePlanner } from "@/store";
import { addDays, fmt, formatTime, todayISO, weekDays, weekRangeLabel } from "@/lib/date";
import type { ISODate, Priority, WorkTask } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Card,
  CardHeader,
  CheckCircle,
  Chip,
  DateNav,
  IconButton,
  PrimaryButton,
  RowMenu,
  Segmented,
  Strike,
  inputCls,
} from "@/components/ui";

export const PRIORITIES: { value: Priority; label: string; color: string }[] = [
  { value: "low", label: "Low", color: "#9fb4c9" },
  { value: "medium", label: "Medium", color: "#8fb08c" },
  { value: "high", label: "High", color: "#e0a25e" },
  { value: "highest", label: "Highest", color: "#e07b4f" },
  { value: "critical", label: "Critical", color: "#d64545" },
];
type Status = "todo" | "progress" | "done";
const STATUSES: { value: Status; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "progress", label: "In progress" },
  { value: "done", label: "Done" },
];
const statusOf = (t: WorkTask): Status => (t.done ? "done" : t.inProgress ? "progress" : "todo");
const STATUS_STYLE: Record<Status, { pill: string; dot: string }> = {
  todo: { pill: "bg-track text-ink-soft", dot: "bg-ink-faint" },
  progress: { pill: "bg-sky/20 text-sky", dot: "bg-sky" },
  done: { pill: "bg-sage/20 text-sage", dot: "bg-sage" },
};

function StatusPill({ status, label, onChange }: { status: Status; label: string; onChange: (s: Status) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Status of ${label}: ${STATUSES.find((o) => o.value === status)!.label}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-7 items-center gap-1 rounded-full border border-line px-2.5 text-[11px] font-medium shadow-sm transition hover:brightness-95 hover:shadow",
          STATUS_STYLE[status].pill,
        )}
      >
        {STATUSES.find((o) => o.value === status)!.label}
        <ChevronDown size={12} className={cn("transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 top-9 z-40 min-w-36 rounded-2xl border border-line bg-canvas p-1 text-[13px] shadow-[var(--glass-shadow)]"
          >
            {STATUSES.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === status}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition hover:bg-track"
                >
                  <span className={cn("size-2 rounded-full", STATUS_STYLE[o.value].dot)} />
                  <span className="flex-1">{o.label}</span>
                  {o.value === status && <Check size={13} className="text-ink-soft" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
const priorityColor = (p: Priority) => PRIORITIES.find((x) => x.value === p)!.color;
const sortTasks = (a: WorkTask, b: WorkTask) =>
  (a.time ?? "99").localeCompare(b.time ?? "99") || a.createdAt - b.createdAt;

const dayLabel = (d: ISODate) => {
  const t = todayISO();
  if (d === t) return "today";
  if (d === addDays(t, 1)) return "tomorrow";
  return fmt(d, { weekday: "short", month: "short", day: "numeric" });
};

export function WorkView() {
  const date = usePlanner((s) => s.selectedDate);
  const setDate = usePlanner((s) => s.setSelectedDate);
  const [view, setView] = useState<"Day" | "Week">("Day");
  const titleRef = useRef<HTMLInputElement>(null);
  const today = todayISO();
  const step = view === "Day" ? 1 : 7;

  const focusAdd = () => {
    setView("Day");
    requestAnimationFrame(() => titleRef.current?.focus());
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={view} options={["Day", "Week"] as const} onChange={setView} />
        <DateNav
          label={view === "Day" ? fmt(date, { weekday: "long", month: "short", day: "numeric" }) : weekRangeLabel(date)}
          onPrev={() => setDate(addDays(date, -step))}
          onNext={() => setDate(addDays(date, step))}
          onToday={() => setDate(today)}
          isToday={date === today}
        />
        <IconButton className="ml-auto size-10" aria-label="Add task" onClick={focusAdd}>
          <Plus size={18} />
        </IconButton>
      </div>

      {view === "Day" ? (
        <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
          <AgendaCard date={date} titleRef={titleRef} />
          <div className="space-y-4">
            <CarriedOverCard date={date} />
            <NextDaysCard date={date} />
          </div>
        </div>
      ) : (
        <WeekBoard
          date={date}
          onOpenDay={(d) => {
            setDate(d);
            setView("Day");
          }}
        />
      )}
      <p className="px-2 text-xs text-ink-faint">Tap a circle to tick. The dots button edits, moves, copies or deletes anything.</p>
    </div>
  );
}

function AgendaCard({ date, titleRef }: { date: ISODate; titleRef: React.RefObject<HTMLInputElement | null> }) {
  const all = usePlanner((s) => s.tasks);
  const addTask = usePlanner((s) => s.addTask);
  const tasks = useMemo(() => all.filter((t) => t.date === date).sort(sortTasks), [all, date]);
  const timed = tasks.filter((t) => t.time);
  const anytime = tasks.filter((t) => !t.time);

  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return titleRef.current?.focus();
    addTask({ title: title.trim(), date, time: time || undefined, priority });
    setTitle("");
    setTime("");
    titleRef.current?.focus();
  };

  return (
    <Card>
      <CardHeader
        title={date === todayISO() ? "Today's agenda" : `${fmt(date, { weekday: "long" })}'s agenda`}
        meta={`${tasks.filter((t) => t.done).length}/${tasks.length} done`}
      />
      <form onSubmit={submit} className="space-y-3">
        <div className="flex gap-2">
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a task"
            aria-label="Task title"
            className={cn(inputCls, "h-11")}
          />
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time (optional)" className={cn(inputCls, "h-11 w-32")} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRIORITIES.map((p) => (
            <Chip key={p.value} color={p.color} active={priority === p.value} onClick={() => setPriority(p.value)}>
              {p.label}
            </Chip>
          ))}
        </div>
        <PrimaryButton type="submit">Add task</PrimaryButton>
      </form>

      <div className="mt-5 space-y-4">
        {tasks.length === 0 && <p className="text-sm text-ink-faint">Nothing planned. Add your first task above.</p>}
        {timed.length > 0 && <TaskGroup label="Scheduled" tasks={timed} />}
        {anytime.length > 0 && <TaskGroup label="Anytime" tasks={anytime} />}
      </div>
    </Card>
  );
}

function TaskGroup({ label, tasks }: { label: string; tasks: WorkTask[] }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-ink-faint">{label}</p>
      <ul>
        <AnimatePresence initial={false}>
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

export function TaskRow({ task, showDate, action }: { task: WorkTask; showDate?: boolean; action?: React.ReactNode }) {
  const toggle = usePlanner((s) => s.toggleTask);
  const update = usePlanner((s) => s.updateTask);
  const copy = usePlanner((s) => s.copyTask);
  const del = usePlanner((s) => s.deleteTask);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const tomorrow = addDays(todayISO() > task.date ? todayISO() : task.date, 1);
  const status = statusOf(task);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0"
    >
      <CheckCircle state={task.done ? "done" : "empty"} label={`Mark ${task.title}`} onClick={() => toggle(task.id)} />
      <span className="size-2 shrink-0 rounded-full" style={{ background: priorityColor(task.priority) }} title={`${task.priority} priority`} />
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const title = String(f.get("title")).trim();
              update(task.id, {
                ...(title && { title }),
                time: String(f.get("time")) || undefined,
                priority: f.get("priority") as Priority,
              });
              setEditing(false);
            }}
            className="flex flex-wrap gap-1.5"
          >
            <input name="title" defaultValue={task.title} autoFocus aria-label="Title" className={cn(inputCls, "h-8 min-w-40 flex-1")} />
            <input name="time" type="time" defaultValue={task.time} aria-label="Time" className={cn(inputCls, "h-8 w-28")} />
            <select name="priority" aria-label="Priority" defaultValue={task.priority} className={cn(inputCls, "h-8 w-28")}>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <button type="submit" className="h-8 rounded-lg bg-inverse px-2.5 text-xs font-semibold text-on-inverse">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="h-8 px-1.5 text-xs text-ink-soft">
              Cancel
            </button>
          </form>
        ) : (
          <>
            <p className="truncate text-sm">
              <Strike on={task.done}>{task.title}</Strike>
            </p>
            {(task.time || showDate) && (
              <p className="text-xs text-ink-faint">
                {showDate && fmt(task.date, { weekday: "short", month: "short", day: "numeric" })}
                {showDate && task.time && " - "}
                {formatTime(task.time)}
              </p>
            )}
          </>
        )}
        {moving && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <input
              type="date"
              autoFocus
              defaultValue={task.date}
              aria-label="Move to date"
              onChange={(e) => {
                if (!e.target.value) return;
                update(task.id, { date: e.target.value });
                setMoving(false);
              }}
              className={cn(inputCls, "h-8 w-40")}
            />
            <button type="button" onClick={() => setMoving(false)} className="text-xs text-ink-soft">
              Cancel
            </button>
          </div>
        )}
      </div>
      {action ?? (
        <StatusPill
          status={status}
          label={task.title}
          onChange={(v) => update(task.id, { done: v === "done", inProgress: v === "progress" })}
        />
      )}
      <RowMenu
        items={[
          { label: "Edit", onClick: () => setEditing(true) },
          { label: "Move to tomorrow", onClick: () => update(task.id, { date: tomorrow }) },
          { label: "Move to date...", onClick: () => setMoving(true) },
          { label: "Copy to next day", onClick: () => copy(task.id, addDays(task.date, 1)) },
          { label: "Delete", danger: true, onClick: () => del(task.id) },
        ]}
      />
    </motion.li>
  );
}

function CarriedOverCard({ date }: { date: ISODate }) {
  const all = usePlanner((s) => s.tasks);
  const move = usePlanner((s) => s.moveTasks);
  const overdue = useMemo(
    () => all.filter((t) => !t.done && t.date < date).sort((a, b) => a.date.localeCompare(b.date)),
    [all, date],
  );
  const target = dayLabel(date);
  return (
    <Card>
      <CardHeader
        title="Carried over"
        meta={overdue.length}
        action={
          overdue.length > 0 && (
            <button
              type="button"
              onClick={() => move(overdue.map((t) => t.id), date)}
              className="glass-strong rounded-full px-3 py-1.5 text-xs font-medium hover:text-ink"
            >
              Move all to {target}
            </button>
          )
        }
      />
      {overdue.length === 0 ? (
        <p className="text-sm text-ink-faint">Nothing left behind.</p>
      ) : (
        <ul>
          <AnimatePresence initial={false}>
            {overdue.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                showDate
                action={
                  <button
                    type="button"
                    onClick={() => move([t.id], date)}
                    className="rounded-full bg-track px-2.5 py-1 text-[11px] font-medium text-ink-soft hover:text-ink"
                  >
                    {target === "today" ? "Today" : "Move here"}
                  </button>
                }
              />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  );
}

function NextDaysCard({ date }: { date: ISODate }) {
  const all = usePlanner((s) => s.tasks);
  const end = addDays(date, 7);
  const upcoming = useMemo(
    () => all.filter((t) => t.date > date && t.date <= end).sort((a, b) => a.date.localeCompare(b.date) || sortTasks(a, b)),
    [all, date, end],
  );
  return (
    <Card>
      <CardHeader title="Next 7 days" meta={upcoming.length} />
      {upcoming.length === 0 ? (
        <p className="text-sm text-ink-faint">Nothing planned for the next 7 days.</p>
      ) : (
        <ul>
          {upcoming.map((t) => (
            <TaskRow key={t.id} task={t} showDate />
          ))}
        </ul>
      )}
    </Card>
  );
}

function WeekBoard({ date, onOpenDay }: { date: ISODate; onOpenDay: (d: ISODate) => void }) {
  const all = usePlanner((s) => s.tasks);
  const toggle = usePlanner((s) => s.toggleTask);
  const today = todayISO();
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      {weekDays(date).map((d) => {
        const tasks = all.filter((t) => t.date === d).sort(sortTasks);
        const done = tasks.filter((t) => t.done).length;
        return (
          <Card key={d} className={cn("p-4 sm:p-4", d === today && "ring-2 ring-accent/40")}>
            <button type="button" onClick={() => onOpenDay(d)} className="mb-3 flex w-full items-baseline justify-between text-left">
              <span>
                <span className="block text-xs text-ink-soft">{fmt(d, { weekday: "short" })}</span>
                <span className="text-xl font-semibold">{fmt(d, { day: "numeric" })}</span>
              </span>
              <span className="text-xs text-ink-faint tabular-nums">
                {done}/{tasks.length}
              </span>
            </button>
            <ul className="space-y-2">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-start gap-2 text-[13px]">
                  <CheckCircle size={20} state={t.done ? "done" : "empty"} label={`Mark ${t.title}`} onClick={() => toggle(t.id)} />
                  <span className="min-w-0 pt-0.5">
                    <Strike on={t.done}>{t.title}</Strike>
                    {t.time && <span className="block text-[11px] text-ink-faint">{formatTime(t.time)}</span>}
                  </span>
                </li>
              ))}
              {tasks.length === 0 && <li className="text-xs text-ink-faint">Free</li>}
            </ul>
            <button type="button" onClick={() => onOpenDay(d)} className="mt-3 text-xs text-ink-soft hover:text-ink">
              Open day
            </button>
          </Card>
        );
      })}
    </div>
  );
}
