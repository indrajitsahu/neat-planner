"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Settings, AlarmClock, CalendarDays, FileText, Info, Paperclip, Plus, Repeat, Star, Sun, Trash2 } from "lucide-react";
import { usePlanner } from "@/store";
import { useDraft } from "@/store/hooks";
import { Popover, Select } from "@/components/Select";
import { addDays, fmt, formatTime, todayISO, weekDays, weekRangeLabel } from "@/lib/date";
import type { ISODate, Priority, WorkTask } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { dueLabel, onDate, repeatLabel } from "@/lib/tasks";
import { StarButton, TaskDetailModal, useAskDelete } from "./TaskDetail";
import { reminderLabel, useItemReminder } from "@/features/reminders/Reminders";
import {
  Card,
  CardHeader,
  CheckCircle,
  Chip,
  DateNav,
  IconButton,
  PrimaryButton,
  ProgressBar,
  QuickChips,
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
  todo: { pill: "bg-track text-ink-soft", dot: "var(--ink-faint)" },
  progress: { pill: "bg-sky/20 text-sky", dot: "var(--sky)" },
  done: { pill: "bg-sage/20 text-sage", dot: "var(--sage)" },
};

function StatusPill({ status, label, onChange }: { status: Status; label: string; onChange: (s: Status) => void }) {
  const { t } = useTranslation();
  return (
    <Select
      ariaLabel={`Status of ${label}`}
      value={status}
      onChange={onChange}
      align="right"
      className={cn("h-7 w-auto shrink-0 gap-1 rounded-full px-2.5 text-[11px] font-medium hover:brightness-95", STATUS_STYLE[status].pill)}
      options={STATUSES.map((o) => ({ value: o.value, label: t(o.label), dot: STATUS_STYLE[o.value].dot }))}
    />
  );
}
const priorityColor = (p: Priority) => PRIORITIES.find((x) => x.value === p)!.color;
const sortTasks = (a: WorkTask, b: WorkTask) =>
  Number(Boolean(b.starred)) - Number(Boolean(a.starred)) ||
  (a.time ?? "99").localeCompare(b.time ?? "99") ||
  a.createdAt - b.createdAt;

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
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.6fr_1fr] [&>*]:min-w-0">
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
    </div>
  );
}

function AgendaCard({ date, titleRef }: { date: ISODate; titleRef: React.RefObject<HTMLInputElement | null> }) {
  const all = usePlanner((s) => s.tasks);
  const addTask = usePlanner((s) => s.addTask);
  const tasks = useMemo(() => all.filter((t) => onDate(t, date)).sort(sortTasks), [all, date]);
  const timed = tasks.filter((t) => t.time);
  const anytime = tasks.filter((t) => !t.time);

  const [title, setTitle] = useDraft("work-task-title");
  const [time, setTime] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [when, setWhen] = useState<"day" | "tomorrow" | "week" | "custom">("day");
  const [customDate, setCustomDate] = useState(date);
  const { t } = useTranslation();
  const done = tasks.filter((x) => x.done).length;
  const pctDone = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const target =
    when === "tomorrow" ? addDays(date, 1) : when === "week" ? addDays(date, ((8 - new Date(date + "T00:00").getDay()) % 7) || 7) : when === "custom" ? customDate : date;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return titleRef.current?.focus();
    addTask({ title: title.trim(), date: target, time: time || undefined, priority });
    setTitle("");
    setTime("");
    setWhen("day");
    titleRef.current?.focus();
  };

  return (
    <Card>
      <CardHeader
        title={date === todayISO() ? "Today's agenda" : `${fmt(date, { weekday: "long" })}'s agenda`}
        meta={`${pctDone}%`}
      />
      <div className="mb-4">
        <p className="flex items-baseline gap-1">
          <span className="text-5xl font-semibold leading-none tracking-tight tabular-nums">{done}</span>
          <span className="text-2xl font-medium text-ink-faint tabular-nums">/{tasks.length}</span>
          <span className="ml-2 text-sm text-ink-soft">{t("done")}</span>
        </p>
        <div className="mt-3">
          <ProgressBar value={pctDone} hatched />
        </div>
      </div>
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
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time (optional)" className={cn(inputCls, "h-11 w-36 shrink-0")} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <QuickChips
            value={when}
            onPick={setWhen}
            options={[
              { key: "day", label: date === todayISO() ? "Today" : fmt(date, { weekday: "short" }) },
              { key: "tomorrow", label: date === todayISO() ? "Tomorrow" : fmt(addDays(date, 1), { weekday: "short" }) },
              { key: "week", label: "Next week" },
              { key: "custom", label: "Custom", icon: <CalendarDays size={11} /> },
            ]}
          />
          {when === "custom" && (
            <input type="date" value={customDate} onChange={(e) => setCustomDate(e.target.value || date)} aria-label="Task date" className={cn(inputCls, "h-7 w-auto px-2 text-xs")} />
          )}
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
        {tasks.length === 0 && <p className="text-sm text-ink-faint">{t("Nothing planned. Add your first task above.")}</p>}
        {timed.length > 0 && <TaskGroup label="Scheduled" tasks={timed} tip />}
        {anytime.length > 0 && <TaskGroup label="Anytime" tasks={anytime} tip={timed.length === 0} />}
      </div>
    </Card>
  );
}

export function SettingsMenu() {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const confirm = usePlanner((s) => s.settings.confirmBeforeDelete !== false);
  const setSetting = usePlanner((s) => s.setSetting);
  const { t } = useTranslation();
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label="Task settings"
        title="Task settings"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-6 place-items-center rounded-full text-ink-faint hover:text-ink"
      >
        <Settings size={14} />
      </button>
      <Popover open={open} anchorRef={ref} onClose={() => setOpen(false)} align="right" className="w-72 p-2">
        <p className="px-2 pb-1 pt-1 text-xs font-semibold text-ink-soft">{t("Settings")}</p>
        <button
          type="button"
          role="switch"
          aria-checked={confirm}
          onClick={() => setSetting({ confirmBeforeDelete: !confirm })}
          className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left hover:bg-track"
        >
          <span>
            <span className="block font-medium">{t("Confirm before deleting")}</span>
            <span className="text-xs text-ink-faint">{confirm ? t("Ask before a task is deleted") : t("Tasks delete in one click")}</span>
          </span>
          <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition", confirm ? "bg-accent" : "bg-line")}>
            <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", confirm ? "left-[22px]" : "left-0.5")} />
          </span>
        </button>
      </Popover>
    </>
  );
}

const HELP = "Tap a circle to tick. Click a task to open its details. The dots button edits, moves, copies or deletes anything.";

function InfoTip() {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label="How to use this list"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        className="grid size-6 place-items-center rounded-full text-ink-faint hover:text-ink"
      >
        <Info size={14} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="glass-strong absolute right-0 top-7 z-20 w-60 rounded-2xl p-3 text-xs leading-relaxed text-ink-soft shadow-[var(--glass-shadow)]"
          >
            {HELP}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

function TaskGroup({ label, tasks, tip }: { label: string; tasks: WorkTask[]; tip?: boolean }) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-medium text-ink-faint">{t(label)}</p>
        {tip && (
          <span className="flex items-center">
            <InfoTip />
            <SettingsMenu />
          </span>
        )}
      </div>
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
  const askDelete = useAskDelete();
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [open, setOpen] = useState(false);
  const reminder = useItemReminder(task.id);
  const steps = task.steps ?? [];
  const today = todayISO();
  const tomorrow = addDays(todayISO() > task.date ? todayISO() : task.date, 1);
  const status = statusOf(task);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className="group flex items-center gap-3 border-b border-line py-2.5 last:border-b-0"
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
            <input name="time" type="time" defaultValue={task.time} aria-label="Time" className={cn(inputCls, "h-8 w-36")} />
            <Select
              name="priority"
              ariaLabel="Priority"
              defaultValue={task.priority}
              className="h-8 w-32"
              options={PRIORITIES.map((p) => ({ value: p.value, label: p.label, dot: p.color }))}
            />
            <button type="submit" className="h-8 rounded-lg bg-inverse px-2.5 text-xs font-semibold text-on-inverse">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="h-8 px-1.5 text-xs text-ink-soft">
              Cancel
            </button>
          </form>
        ) : (
          <>
            <button type="button" onClick={() => setOpen(true)} className="block w-full min-w-0 text-left">
              <p className="truncate text-sm">
                <Strike on={task.done}>{task.title}</Strike>
              </p>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-faint">
                {task.starred && <Star size={11} className="fill-[#e0a25e] text-[#e0a25e]" aria-label="Starred" />}
                {task.myDay === today && (
                  <span className="flex items-center gap-1">
                    <Sun size={11} /> My Day
                  </span>
                )}
                {(showDate || task.myDay === today || task.date !== today) && (
                  <span className={cn("flex items-center gap-1", !task.done && task.date < today && "text-danger")}>
                    <CalendarDays size={11} /> {showDate ? fmt(task.date, { weekday: "short", month: "short", day: "numeric" }) : dueLabel(task.date)}
                  </span>
                )}
                {task.time && <span>{formatTime(task.time)}</span>}
                {steps.length > 0 && (
                  <span>
                    {steps.filter((x) => x.done).length} of {steps.length}
                  </span>
                )}
                {task.repeat && (
                  <span title={repeatLabel(task.repeat)} className="flex items-center gap-1">
                    <Repeat size={11} />
                    <span className="sr-only">{repeatLabel(task.repeat)}</span>
                  </span>
                )}
                {reminder?.triggerAt && (
                  <span title={`Reminder: ${reminderLabel(reminder.triggerAt)}`}>
                    <AlarmClock size={11} />
                  </span>
                )}
                {task.attachments?.length ? (
                  <span title={`${task.attachments.length} file(s)`}>
                    <Paperclip size={11} />
                  </span>
                ) : null}
                {task.note && (
                  <span title="Has a note">
                    <FileText size={11} />
                  </span>
                )}
              </span>
            </button>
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
      <div className="relative flex shrink-0 items-center">
        {/* Hover-only quick actions float over the title, so they never reserve space */}
        <div className="pointer-events-none absolute right-full top-1/2 z-10 mr-1 flex -translate-y-1/2 items-center gap-0.5 rounded-full border border-line bg-canvas/90 p-0.5 opacity-0 shadow-sm backdrop-blur transition-opacity duration-150 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 [@media(hover:none)]:hidden">
          <StarButton task={task} />
          <button
            type="button"
            aria-label={`Delete ${task.title}`}
            title="Delete"
            onClick={() => askDelete(task.id)}
            className="grid size-7 shrink-0 place-items-center rounded-full text-ink-faint hover:bg-track hover:text-danger"
          >
            <Trash2 size={15} />
          </button>
        </div>
        {action ?? (
        <StatusPill
          status={status}
          label={task.title}
          onChange={(v) =>
            // Completing goes through toggle so a repeating task schedules its next copy
            v === "done" && !task.done ? toggle(task.id) : update(task.id, { done: v === "done", inProgress: v === "progress" })
          }
        />
        )}
      </div>
      <RowMenu
        items={[
          { label: "Open details", onClick: () => setOpen(true) },
          { label: "Edit", onClick: () => setEditing(true) },
          { label: "Move to tomorrow", onClick: () => update(task.id, { date: tomorrow }) },
          { label: "Move to date...", onClick: () => setMoving(true) },
          { label: "Copy to next day", onClick: () => copy(task.id, addDays(task.date, 1)) },
          { label: task.starred ? "Unstar" : "Star", onClick: () => update(task.id, { starred: !task.starred }) },
          { label: "Delete", danger: true, onClick: () => askDelete(task.id) },
        ]}
      />
      <TaskDetailModal taskId={open ? task.id : null} onClose={() => setOpen(false)} />
    </motion.li>
  );
}

function CarriedOverCard({ date }: { date: ISODate }) {
  const all = usePlanner((s) => s.tasks);
  const move = usePlanner((s) => s.moveTasks);
  const { t } = useTranslation();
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
        <p className="text-sm text-ink-faint">{t("Nothing left behind.")}</p>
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
  const { t } = useTranslation();
  const upcoming = useMemo(
    () => all.filter((t) => t.date > date && t.date <= end).sort((a, b) => a.date.localeCompare(b.date) || sortTasks(a, b)),
    [all, date, end],
  );
  return (
    <Card>
      <CardHeader title="Next 7 days" meta={upcoming.length} />
      {upcoming.length === 0 ? (
        <p className="text-sm text-ink-faint">{t("Nothing planned for the next 7 days.")}</p>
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
