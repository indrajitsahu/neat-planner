import { addDays, fmt, todayISO } from "./date";
import type { ISODate, TaskRepeat, WorkTask } from "./types";

// A task shows on its planned day, and also on the day it was added to My Day
export const onDate = (t: WorkTask, d: ISODate) => t.date === d || t.myDay === d;

const dow = (d: ISODate) => new Date(`${d}T00:00:00`).getDay();

function addMonths(d: ISODate, n: number): ISODate {
  const [y, m, day] = d.split("-").map(Number);
  const last = new Date(y, m - 1 + n + 1, 0).getDate();
  const next = new Date(y, m - 1 + n, Math.min(day, last));
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

export function nextOccurrence(d: ISODate, r: TaskRepeat): ISODate {
  if (r.weekdays) {
    let n = addDays(d, 1);
    while (dow(n) === 0 || dow(n) === 6) n = addDays(n, 1);
    return n;
  }
  if (r.unit === "day") return addDays(d, r.every);
  if (r.unit === "week") return addDays(d, 7 * r.every);
  return addMonths(d, r.unit === "month" ? r.every : 12 * r.every);
}

export function repeatLabel(r: TaskRepeat) {
  if (r.weekdays) return "Weekdays";
  const names = { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };
  return r.every === 1 ? names[r.unit] : `Every ${r.every} ${r.unit}s`;
}

export function dueLabel(d: ISODate) {
  const t = todayISO();
  if (d === t) return "Today";
  if (d === addDays(t, 1)) return "Tomorrow";
  if (d === addDays(t, -1)) return "Yesterday";
  return fmt(d, { weekday: "short", month: "short", day: "numeric" });
}

export function relativeTime(ms: number) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} day${d === 1 ? "" : "s"} ago` : `on ${new Date(ms).toLocaleDateString()}`;
}
