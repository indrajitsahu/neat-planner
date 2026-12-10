"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Trash2 } from "lucide-react";
import { usePlanner } from "@/store";
import { MOOD_LEVELS, averageMood, moodColor, moodScore, sortedLogs } from "@/lib/mood";
import { addDays, fmt, formatTime, minutesOf } from "@/lib/date";
import type { ISODate, MoodLog } from "@/lib/types";
import { cn } from "@/lib/utils";

const EMPTY: MoodLog[] = [];

// Smooth path through points (cubic bezier with horizontal tangents)
function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length === 0) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    d += ` C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
  }
  return d;
}

export function MoodTimeline({
  date,
  compact = false,
  onEdit,
}: {
  date: ISODate;
  compact?: boolean;
  onEdit: (log: MoodLog) => void;
}) {
  const raw = usePlanner((s) => s.moodLogs[date] ?? EMPTY);
  const deleteMood = usePlanner((s) => s.deleteMood);
  const logs = sortedLogs(raw);
  const [activeId, setActiveId] = useState<string | null>(null);

  if (logs.length === 0) {
    return <p className="py-4 text-center text-sm text-ink-faint">No moods logged for this day yet.</p>;
  }

  // x range: at least 6:00-22:00, widened to fit early/late entries, snapped to hours
  const mins = logs.map((l) => minutesOf(l.timestamp));
  const start = Math.floor(Math.min(6 * 60, mins[0] - 30) / 60) * 60;
  const end = Math.ceil(Math.max(22 * 60, mins[mins.length - 1] + 30) / 60) * 60;
  const x = (m: number) => ((m - start) / (end - start)) * 100;
  const y = (score: number) => 8 + ((5 - score) / 4) * 84; // keep dots off the edges

  const pts = logs.map((l) => ({ log: l, x: x(minutesOf(l.timestamp)), y: y(moodScore(l.level)) }));
  const hourStep = compact ? 6 : 3;
  const ticks: number[] = [];
  for (let m = start; m <= end; m += hourStep * 60) ticks.push(m);

  const active = pts.find((p) => p.log.id === activeId);

  return (
    <div className="flex gap-2">
      {!compact && (
        <div className="relative w-12 shrink-0 text-[10px] text-ink-faint" style={{ height: 200 }}>
          {MOOD_LEVELS.map((m) => (
            <span key={m.level} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(m.score)}%` }}>
              {m.level}
            </span>
          ))}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div
          className="relative"
          style={{ height: compact ? 96 : 200 }}
          onMouseLeave={() => setActiveId(null)}
        >
          <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {MOOD_LEVELS.map((m) => (
              <line
                key={m.level}
                x1="0"
                x2="100"
                y1={y(m.score)}
                y2={y(m.score)}
                stroke="var(--line)"
                strokeDasharray="2 3"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <motion.path
              d={smoothPath(pts)}
              fill="none"
              stroke="var(--ink-faint)"
              strokeWidth={2}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          </svg>

          {pts.map((p) => (
            <button
              key={p.log.id}
              type="button"
              aria-label={`${formatTime(p.log.timestamp)}: ${p.log.level}`}
              onMouseEnter={() => setActiveId(p.log.id)}
              onFocus={() => setActiveId(p.log.id)}
              onClick={() => setActiveId((id) => (id === p.log.id ? null : p.log.id))}
              className={cn(
                "absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition-transform",
                compact ? "size-5" : "size-6",
                activeId === p.log.id && "scale-125",
              )}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              <span
                className={cn("rounded-full border-2 border-[var(--glass-strong)] shadow", compact ? "size-3" : "size-3.5")}
                style={{ background: moodColor(p.log.level) }}
              />
            </button>
          ))}

          <AnimatePresence>
            {active && (
              <motion.div
                key={active.log.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="glass-strong absolute z-30 w-56 rounded-2xl p-3 text-left text-xs"
                style={{
                  left: active.x > 55 ? undefined : `calc(${active.x}% + 14px)`,
                  right: active.x > 55 ? `calc(${100 - active.x}% + 14px)` : undefined,
                  top: active.y < 50 ? `${active.y}%` : undefined,
                  bottom: active.y >= 50 ? `${100 - active.y}%` : undefined,
                }}
              >
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ background: moodColor(active.log.level) }} />
                  <span className="text-sm font-semibold">{active.log.level}</span>
                  <span className="ml-auto text-ink-faint">{formatTime(active.log.timestamp)}</span>
                </div>
                {active.log.feelings.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {active.log.feelings.map((f) => (
                      <span key={f} className="rounded-full bg-track px-2 py-0.5">
                        {f}
                      </span>
                    ))}
                  </div>
                )}
                {active.log.factors.length > 0 && (
                  <p className="mt-2 text-ink-soft">Impact: {active.log.factors.join(", ")}</p>
                )}
                {active.log.note && <p className="mt-1.5 italic text-ink-soft">{active.log.note}</p>}
                <div className="mt-2.5 flex gap-1 border-t border-line pt-2">
                  <button
                    type="button"
                    onClick={() => onEdit(active.log)}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-track"
                  >
                    <Pencil size={12} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteMood(date, active.log.id);
                      setActiveId(null);
                    }}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-danger hover:bg-track"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="relative mt-1.5 h-4 text-[10px] text-ink-faint">
          {ticks.map((m) => (
            <span key={m} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: `${x(m)}%` }}>
              {formatTime(`${String(Math.floor(m / 60) % 24).padStart(2, "0")}:00`).replace(":00", "")}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// Daily average mood for the 7 days ending on `date`
export function MoodWeek({ date }: { date: ISODate }) {
  const moodLogs = usePlanner((s) => s.moodLogs);
  const setDate = usePlanner((s) => s.setSelectedDate);
  const days = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {days.map((d) => {
        const avg = averageMood(moodLogs[d]);
        const n = moodLogs[d]?.length ?? 0;
        return (
          <button
            key={d}
            type="button"
            onClick={() => setDate(d)}
            title={avg ? `${avg.level} on average (${n} log${n === 1 ? "" : "s"})` : "No logs"}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-2xl py-2 text-[11px] transition hover:bg-track",
              d === date && "bg-track",
            )}
          >
            <span className="text-ink-faint">{fmt(d, { weekday: "short" })}</span>
            <span
              className="size-4 rounded-full"
              style={{ background: avg ? avg.color : "transparent", border: avg ? undefined : "1.5px dashed var(--ink-faint)" }}
            />
            <span className="text-ink-soft">{avg?.level ?? "-"}</span>
          </button>
        );
      })}
    </div>
  );
}
