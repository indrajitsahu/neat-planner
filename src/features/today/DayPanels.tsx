"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CalendarDays, Clock, Droplet, Minus, Plus } from "lucide-react";
import { usePlanner } from "@/store";
import { scheduleFor } from "@/store/selectors";
import { addDays, fmt, formatTime, todayISO } from "@/lib/date";
import { MOOD_LEVELS, moodColor, sortedLogs } from "@/lib/mood";
import type { ISODate, MoodLog, Reminder } from "@/lib/types";
import { NotificationsToggle, TickButton, quickStamp, reminderLabel, tabLabel } from "@/features/reminders/Reminders";
import { cn } from "@/lib/utils";
import {
  Card,
  CardHeader,
  CheckCircle,
  Collapse,
  IconButton,
  ProgressRing,
  QuickChips,
  RowMenu,
  Strike,
  inputCls,
} from "@/components/ui";
import { MoodModal, closedMood, type MoodModalState } from "@/features/mood/MoodModal";
import { MoodTimeline } from "@/features/mood/MoodTimeline";

const EMPTY_MOODS: MoodLog[] = [];

const listItem = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, height: 0, marginTop: 0 },
};

function AddForm({ open, onSubmit, children }: { open: boolean; onSubmit: () => void; children: React.ReactNode }) {
  return (
    <Collapse open={open}>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
        <button type="submit" className="sr-only">
          Add
        </button>
      </form>
    </Collapse>
  );
}

export function ScheduleCard({ date }: { date: ISODate }) {
  const schedule = usePlanner((s) => s.schedule);
  const done = usePlanner((s) => s.scheduleLog[date]);
  const toggle = usePlanner((s) => s.toggleScheduleBlock);
  const add = usePlanner((s) => s.addScheduleBlock);
  const remove = usePlanner((s) => s.removeScheduleBlock);
  const blocks = useMemo(() => scheduleFor({ schedule }, date), [schedule, date]);
  const doneIds = done ?? [];

  const [open, setOpen] = useState(false);
  const [time, setTime] = useState("09:00");
  const [title, setTitle] = useState("");
  const [daily, setDaily] = useState(true);

  return (
    <Card>
      <CardHeader
        title={`${fmt(date, { weekday: "long" })} schedule`}
        meta={`${blocks.filter((b) => doneIds.includes(b.id)).length}/${blocks.length}`}
        action={
          <IconButton aria-label="Add schedule block" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <Plus size={16} className={open ? "rotate-45 transition" : "transition"} />
          </IconButton>
        }
      />
      <AddForm
        open={open}
        onSubmit={() => {
          if (!title.trim()) return;
          add({ time, title: title.trim(), repeat: daily ? "daily" : date });
          setTitle("");
          setOpen(false);
        }}
      >
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={cn(inputCls, "w-36")} aria-label="Time" />
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What happens" className={inputCls} aria-label="Title" />
        <button
          type="button"
          onClick={() => setDaily((d) => !d)}
          className="h-10 shrink-0 rounded-xl border border-line px-2.5 text-xs text-ink-soft"
          title="Repeat every day or only this day"
        >
          {daily ? "Daily" : "Once"}
        </button>
      </AddForm>
      <ul className="space-y-1">
        <AnimatePresence initial={false}>
          {blocks.map((b) => {
            const isDone = doneIds.includes(b.id);
            return (
              <motion.li
                key={b.id}
                layout
                {...listItem}
                style={{ ["--tint" as string]: ["var(--accent)", "var(--sky)", "var(--sage)", "var(--pink)"][blocks.indexOf(b) % 4] }}
                className={cn("flex items-start gap-3 rounded-2xl rounded-l-md py-2 pl-2 pr-1 tint-pill", isDone && "opacity-60")}
              >
                <CheckCircle state={isDone ? "done" : "empty"} label={`Mark ${b.title}`} onClick={() => toggle(date, b.id)} />
                <span className="w-16 shrink-0 pt-0.5 text-sm tabular-nums text-ink-soft">{formatTime(b.time)}</span>
                <div className="min-w-0 flex-1 pt-0.5 text-sm">
                  <Strike on={isDone}>{b.title}</Strike>
                  {b.note && <p className="text-xs text-ink-faint">{b.note}</p>}
                </div>
                <RowMenu items={[{ label: "Delete", danger: true, onClick: () => remove(b.id) }]} />
              </motion.li>
            );
          })}
        </AnimatePresence>
        {blocks.length === 0 && <li className="py-2 text-sm text-ink-faint">Nothing scheduled. Tap + to add a block.</li>}
      </ul>
    </Card>
  );
}

export function TrackersCard({ date }: { date: ISODate }) {
  const trackers = usePlanner((s) => s.trackers);
  const log = usePlanner((s) => s.trackerLog[date]);
  const setValue = usePlanner((s) => s.setTrackerValue);
  const add = usePlanner((s) => s.addTracker);
  const remove = usePlanner((s) => s.removeTracker);
  const values = log ?? {};

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState(1);

  return (
    <Card>
      <CardHeader
        title="Trackers"
        meta={`${trackers.filter((t) => (values[t.id] ?? 0) >= t.target).length}/${trackers.length}`}
        action={
          <IconButton aria-label="Add tracker" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <Plus size={16} className={open ? "rotate-45 transition" : "transition"} />
          </IconButton>
        }
      />
      <AddForm
        open={open}
        onSubmit={() => {
          if (!name.trim()) return;
          add({ name: name.trim(), target: Math.max(1, target) });
          setName("");
          setTarget(1);
          setOpen(false);
        }}
      >
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Habit or supplement" className={inputCls} aria-label="Tracker name" />
        <input
          type="number"
          min={1}
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
          className={cn(inputCls, "w-20")}
          aria-label="Daily target"
          title="Daily target (1 = simple check)"
        />
      </AddForm>
      <ul className="space-y-1">
        <AnimatePresence initial={false}>
          {trackers.map((t) => {
            const v = values[t.id] ?? 0;
            const complete = v >= t.target;
            return (
              <motion.li key={t.id} layout {...listItem} className="flex items-center gap-3 py-2">
                {t.target === 1 ? (
                  <CheckCircle
                    state={complete ? "done" : "empty"}
                    label={`Mark ${t.name}`}
                    onClick={() => setValue(date, t.id, complete ? 0 : 1)}
                  />
                ) : (
                  <ProgressRing value={(Math.min(v, t.target) / t.target) * 100} size={26} stroke={2.5} color="var(--sky)" />
                )}
                <div className="min-w-0 flex-1 text-sm">
                  <Strike on={complete && t.target === 1}>{t.name}</Strike>
                  {(t.note || t.target > 1) && (
                    <p className="text-xs text-ink-faint">
                      {t.target > 1 ? `${v} of ${t.target} ${t.unit ?? ""}` : t.note}
                    </p>
                  )}
                </div>
                {t.target > 1 && (
                  <div className="flex items-center gap-1">
                    <IconButton variant="ghost" className="size-7" aria-label={`Less ${t.name}`} onClick={() => setValue(date, t.id, v - 1)}>
                      <Minus size={14} />
                    </IconButton>
                    <IconButton variant="ghost" className="size-7" aria-label={`More ${t.name}`} onClick={() => setValue(date, t.id, v + 1)}>
                      <Plus size={14} />
                    </IconButton>
                  </div>
                )}
                <RowMenu items={[{ label: "Delete", danger: true, onClick: () => remove(t.id) }]} />
              </motion.li>
            );
          })}
        </AnimatePresence>
        {trackers.length === 0 && <li className="py-2 text-sm text-ink-faint">No trackers yet.</li>}
      </ul>
      <WaterSection date={date} />
      <MoodSection date={date} />
      <EnergySection date={date} />
    </Card>
  );
}

function SubSection({ title, meta, children }: { title: string; meta?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <div className="flex items-center gap-1 text-xs text-ink-soft">{meta}</div>
      </div>
      {children}
    </div>
  );
}

function WaterSection({ date }: { date: ISODate }) {
  const value = usePlanner((s) => s.waterLog[date] ?? 0);
  const goal = usePlanner((s) => s.settings.waterGoal);
  const setWater = usePlanner((s) => s.setWater);
  const setGoal = usePlanner((s) => s.setWaterGoal);
  const [editingGoal, setEditingGoal] = useState(false);

  return (
    <SubSection
      title="Water"
      meta={
        <>
          <span className="tabular-nums">
            {value} of {goal} glasses
          </span>
          <RowMenu items={[{ label: "Edit daily goal", onClick: () => setEditingGoal(true) }]} />
        </>
      }
    >
      <Collapse open={editingGoal}>
        <form
          className="mb-3 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setGoal(Number(new FormData(e.currentTarget).get("goal")));
            setEditingGoal(false);
          }}
        >
          <input name="goal" type="number" min={1} max={20} defaultValue={goal} autoFocus className={cn(inputCls, "w-24")} aria-label="Daily water goal" />
          <button type="submit" className="h-10 rounded-xl bg-inverse px-3 text-xs font-semibold text-on-inverse">
            Save
          </button>
          <button type="button" onClick={() => setEditingGoal(false)} className="h-10 px-2 text-xs text-ink-soft">
            Cancel
          </button>
        </form>
      </Collapse>
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: goal }, (_, i) => {
          const filled = i < value;
          return (
            <motion.button
              key={i}
              type="button"
              whileTap={{ scale: 0.8 }}
              aria-label={`${i + 1} glass${i ? "es" : ""}`}
              aria-pressed={filled}
              // Tapping the last filled drop empties it; any other drop fills up to it
              onClick={() => setWater(date, value === i + 1 ? i : i + 1)}
              className="grid size-8 place-items-center rounded-full transition hover:bg-track"
            >
              <motion.span
                animate={{ scale: filled ? 1 : 0.85, opacity: filled ? 1 : 0.5 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
              >
                <Droplet
                  size={20}
                  className="text-sky transition-colors"
                  fill={filled ? "currentColor" : "transparent"}
                  strokeWidth={1.8}
                />
              </motion.span>
            </motion.button>
          );
        })}
      </div>
    </SubSection>
  );
}

function MoodSection({ date }: { date: ISODate }) {
  const raw = usePlanner((s) => s.moodLogs[date] ?? EMPTY_MOODS);
  const logs = sortedLogs(raw);
  const latest = logs[logs.length - 1];
  const [modal, setModal] = useState<MoodModalState>(closedMood);
  const [showTimeline, setShowTimeline] = useState(false);

  return (
    <SubSection
      title="Mood"
      meta={
        latest ? (
          <span className="font-medium" style={{ color: moodColor(latest.level) }}>
            {latest.level}
          </span>
        ) : (
          <span className="text-ink-faint">Not logged</span>
        )
      }
    >
      <div className="grid grid-cols-5 gap-1">
        {MOOD_LEVELS.map((m) => {
          const active = latest?.level === m.level;
          return (
            <button
              key={m.level}
              type="button"
              onClick={() => setModal({ open: true, level: m.level })}
              className={cn(
                "h-8 rounded-full text-[12px] font-medium transition active:scale-95",
                active ? "bg-inverse text-on-inverse" : "bg-track text-ink-soft hover:text-ink",
              )}
            >
              {m.level}
            </button>
          );
        })}
      </div>
      {logs.length > 0 && (
        <button
          type="button"
          onClick={() => setShowTimeline((v) => !v)}
          aria-expanded={showTimeline}
          className="mt-2.5 text-xs text-ink-soft hover:text-ink"
        >
          {logs.length} log{logs.length === 1 ? "" : "s"} {date === todayISO() ? "today" : "this day"} -{" "}
          <span className="underline underline-offset-2">{showTimeline ? "Hide timeline" : "View timeline"}</span>
        </button>
      )}
      <Collapse open={showTimeline && logs.length > 0}>
        <div className="pt-3">
          <MoodTimeline date={date} compact onEdit={(log) => setModal({ open: true, level: log.level, editing: log })} />
        </div>
      </Collapse>
      <MoodModal date={date} state={modal} onClose={() => setModal(closedMood)} />
    </SubSection>
  );
}

function EnergySection({ date }: { date: ISODate }) {
  const value = usePlanner((s) => s.energyLog[date]);
  const setEnergy = usePlanner((s) => s.setEnergy);
  return (
    <SubSection title="Energy" meta={<span className="tabular-nums">{value ?? "-"} of 5</span>}>
      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => setEnergy(date, value === n ? undefined : n)}
            className={cn(
              "h-8 rounded-full text-[13px] font-medium tabular-nums transition active:scale-95",
              value === n ? "bg-inverse text-on-inverse" : "bg-track text-ink-soft hover:text-ink",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </SubSection>
  );
}

export function ComingUpCard({ date }: { date: ISODate }) {
  const events = usePlanner((s) => s.events);
  const end = addDays(date, 7);
  const upcoming = useMemo(
    () =>
      events
        .filter((e) => e.date > date && e.date <= end)
        .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))),
    [events, date, end],
  );
  return (
    <Card>
      <CardHeader
        title="Coming up"
        action={
          <Link href="/calendar" className="glass-strong rounded-full px-3 py-1.5 text-xs font-medium text-ink-soft hover:text-ink">
            Calendar
          </Link>
        }
      />
      {upcoming.length === 0 ? (
        <p className="text-sm text-ink-faint">Nothing in the next 7 days</p>
      ) : (
        <ul className="space-y-2.5">
          {upcoming.map((e) => (
            <li key={e.id} className="flex items-center gap-3 text-sm">
              <span className="w-12 shrink-0 text-center">
                <span className="block text-[10px] uppercase text-ink-faint">{fmt(e.date, { weekday: "short" })}</span>
                <span className="block font-semibold tabular-nums">{fmt(e.date, { day: "numeric" })}</span>
              </span>
              <span className="min-w-0 flex-1 truncate">{e.title}</span>
              {e.time && <span className="text-xs text-ink-faint">{formatTime(e.time)}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function RemindersCard({ date }: { date: ISODate }) {
  const all = usePlanner((s) => s.reminders);
  const add = usePlanner((s) => s.addReminder);
  const toggle = usePlanner((s) => s.toggleReminder);
  const remove = usePlanner((s) => s.removeReminder);
  // Carries forward every day until ticked; stays visible (ticked) on the day it was done
  const visible = all
    .filter((r) => r.createdOn <= date && (!r.doneOn || r.doneOn >= date))
    .sort((a, b) => (a.triggerAt ?? "").localeCompare(b.triggerAt ?? ""));
  const upcoming = all.filter((r) => r.createdOn > date && !r.doneOn).sort((a, b) => (a.triggerAt ?? "").localeCompare(b.triggerAt ?? ""));
  const open = visible.filter((r) => !r.doneOn || r.doneOn > date).length;

  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [at, setAt] = useState("");
  const [chip, setChip] = useState<"today" | "tomorrow" | "week" | "custom">();
  const atRef = useRef<HTMLInputElement>(null);

  const row = (r: Reminder, upcomingRow = false) => {
    const done = r.doneOn === date;
    return (
      <motion.li key={r.id} layout {...listItem} className="flex items-center gap-3 py-1.5">
        <CheckCircle state={done ? "done" : "empty"} label={`Mark ${r.text}`} onClick={() => toggle(r.id, date)} />
        <div className="min-w-0 flex-1 text-sm">
          <Strike on={done}>{r.text}</Strike>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-faint">
            {r.triggerAt && <span>{upcomingRow ? reminderLabel(r.triggerAt) : formatTime(r.triggerAt.slice(11))}</span>}
            {!r.triggerAt && r.createdOn < date && !done && <span>Since {fmt(r.createdOn, { month: "short", day: "numeric" })}</span>}
            {r.sourceTab && r.sourceTab !== "today" && (
              <Link href={`/${r.sourceTab}`} className="rounded-full bg-accent/15 px-1.5 py-px text-[10px] font-semibold text-accent hover:bg-accent/25">
                {tabLabel(r.sourceTab)}
              </Link>
            )}
          </p>
        </div>
        <RowMenu items={[{ label: "Delete", danger: true, onClick: () => remove(r.id) }]} />
      </motion.li>
    );
  };

  return (
    <Card>
      <CardHeader
        title="Reminders"
        meta={`${open} open`}
        action={
          <span className="flex items-center gap-1">
            <NotificationsToggle compact />
            <IconButton aria-label="Add reminder" aria-expanded={adding} onClick={() => setAdding((o) => !o)}>
              <Plus size={16} className={adding ? "rotate-45 transition" : "transition"} />
            </IconButton>
          </span>
        }
      />
      <AddForm
        open={adding}
        onSubmit={() => {
          if (!text.trim()) return;
          add(text.trim(), date, at || undefined);
          setText("");
          setAt("");
          setChip(undefined);
          setAdding(false);
        }}
      >
        <div className="flex w-full flex-col gap-2">
          <div className="flex gap-2">
            <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Remember to..." className={inputCls} aria-label="Reminder" />
            <TickButton disabled={!text.trim()} label="Save reminder" />
          </div>
          <QuickChips
            value={chip}
            onPick={(k) => {
              setChip(k);
              if (k === "custom") requestAnimationFrame(() => atRef.current?.focus());
              else setAt(quickStamp(k));
            }}
            options={[
              { key: "today", label: "Today", icon: <Bell size={11} /> },
              { key: "tomorrow", label: "Tomorrow", icon: <Clock size={11} /> },
              { key: "week", label: "Next week", icon: <Clock size={11} /> },
              { key: "custom", label: "Custom", icon: <CalendarDays size={11} /> },
            ]}
          />
          {(chip || at) && (
            <input
              ref={atRef}
              type="datetime-local"
              value={at}
              onChange={(e) => {
                setAt(e.target.value);
                setChip("custom");
              }}
              aria-label="Remind at (optional)"
              title="Remind at (optional)"
              className={cn(inputCls, "px-2 text-xs")}
            />
          )}
        </div>
      </AddForm>
      {visible.length === 0 && upcoming.length === 0 ? (
        <p className="text-sm text-ink-faint">
          Nothing to remember. Add something with + and it stays every day until you check it off. Add a time to get a notification.
        </p>
      ) : (
        <ul className="space-y-1">
          <AnimatePresence initial={false}>{visible.map((r) => row(r))}</AnimatePresence>
        </ul>
      )}
      {upcoming.length > 0 && (
        <>
          <p className="mb-1 mt-3 text-xs font-medium text-ink-faint">Upcoming</p>
          <ul className="space-y-1">{upcoming.slice(0, 6).map((r) => row(r, true))}</ul>
        </>
      )}
    </Card>
  );
}
