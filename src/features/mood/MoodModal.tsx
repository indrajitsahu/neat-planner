"use client";

import { useState } from "react";
import { usePlanner } from "@/store";
import { FACTORS, MOOD_LEVELS, feelingsFor } from "@/lib/mood";
import { fmt, nowTime } from "@/lib/date";
import type { ISODate, MoodLevel, MoodLog } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Chip, Field, Modal, PrimaryButton, inputCls } from "@/components/ui";

export interface MoodModalState {
  open: boolean;
  level: MoodLevel;
  editing?: MoodLog;
}

export const closedMood: MoodModalState = { open: false, level: "Good" };

export function MoodModal({
  date,
  state,
  onClose,
}: {
  date: ISODate;
  state: MoodModalState;
  onClose: () => void;
}) {
  return (
    <Modal
      open={state.open}
      onClose={onClose}
      title={state.editing ? "Edit mood" : `How are you feeling? `}
    >
      {/* Remounts on every open, so the form state starts fresh */}
      <MoodForm date={date} initialLevel={state.level} editing={state.editing} onDone={onClose} />
    </Modal>
  );
}

const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function MoodForm({
  date,
  initialLevel,
  editing,
  onDone,
}: {
  date: ISODate;
  initialLevel: MoodLevel;
  editing?: MoodLog;
  onDone: () => void;
}) {
  const addMood = usePlanner((s) => s.addMood);
  const updateMood = usePlanner((s) => s.updateMood);
  const [level, setLevel] = useState<MoodLevel>(editing?.level ?? initialLevel);
  const [time, setTime] = useState(editing?.timestamp ?? nowTime());
  const [feelings, setFeelings] = useState<string[]>(editing?.feelings ?? []);
  const [factors, setFactors] = useState<string[]>(editing?.factors ?? []);
  const [note, setNote] = useState(editing?.note ?? "");

  const options = feelingsFor(level);

  const save = (withDetails: boolean) => {
    const log = withDetails
      ? { timestamp: time, level, feelings: feelings.filter((f) => options.includes(f)), factors, note: note.trim() || undefined }
      : { timestamp: time, level, feelings: [], factors: [] };
    if (editing) updateMood(date, editing.id, log);
    else addMood(date, log);
    onDone();
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      <p className="-mt-2 text-xs text-ink-faint">{fmt(date, { weekday: "long", month: "short", day: "numeric" })}</p>

      <div className="grid grid-cols-5 gap-1.5">
        {MOOD_LEVELS.map((m) => (
          <button
            key={m.level}
            type="button"
            onClick={() => setLevel(m.level)}
            aria-pressed={level === m.level}
            className="flex flex-col items-center gap-1.5 rounded-2xl py-2.5 text-xs font-medium transition"
            style={
              level === m.level
                ? { background: m.color, color: "white" }
                : { background: "var(--track)", color: "var(--ink-soft)" }
            }
          >
            <span
              className="size-3 rounded-full border-2"
              style={{ borderColor: level === m.level ? "white" : m.color, background: level === m.level ? "white" : "transparent" }}
            />
            {m.level}
          </button>
        ))}
      </div>

      <Field label="Time">
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={cn(inputCls, "w-36")} required />
      </Field>

      <div className="space-y-2">
        <p className="text-sm font-medium">What best describes this feeling?</p>
        <div className="flex flex-wrap gap-1.5">
          {options.map((f) => (
            <Chip key={f} active={feelings.includes(f)} onClick={() => setFeelings((l) => toggleIn(l, f))}>
              {f}
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">What&apos;s having the biggest impact?</p>
        <div className="flex flex-wrap gap-1.5">
          {FACTORS.map((f) => (
            <Chip key={f} active={factors.includes(f)} onClick={() => setFactors((l) => toggleIn(l, f))}>
              {f}
            </Chip>
          ))}
        </div>
      </div>

      <Field label="Note (optional)">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything worth remembering" className={inputCls} />
      </Field>

      <div className="space-y-2">
        <PrimaryButton type="submit">{editing ? "Save changes" : "Save log"}</PrimaryButton>
        {!editing && (
          <button type="button" onClick={() => save(false)} className="w-full py-1.5 text-xs text-ink-soft hover:text-ink">
            Quick log without details
          </button>
        )}
      </div>
    </form>
  );
}
