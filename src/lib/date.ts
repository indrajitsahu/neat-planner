import type { ISODate, Time } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

export const toISO = (d: Date): ISODate =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromISO = (iso: ISODate): Date => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const todayISO = () => toISO(new Date());

export const addDays = (iso: ISODate, n: number): ISODate => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

// Monday-based week
export const startOfWeek = (iso: ISODate): ISODate => {
  const d = fromISO(iso);
  const offset = (d.getDay() + 6) % 7;
  return addDays(iso, -offset);
};

export const weekDays = (iso: ISODate): ISODate[] => {
  const start = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

export const fmt = (iso: ISODate, opts: Intl.DateTimeFormatOptions) =>
  fromISO(iso).toLocaleDateString("en-US", opts);

export const weekRangeLabel = (iso: ISODate) => {
  const days = weekDays(iso);
  return `${fmt(days[0], { month: "short", day: "numeric" })} - ${fmt(days[6], {
    month: "short",
    day: "numeric",
  })}`;
};

export const formatTime = (t?: Time) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suffix}`;
};

export const nowTime = (): Time => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const startOfMonth = (iso: ISODate): ISODate => `${iso.slice(0, 7)}-01`;

export const addMonths = (iso: ISODate, n: number): ISODate => {
  const d = fromISO(startOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return toISO(d);
};

// Mon-first grid covering the whole month (5 or 6 rows)
export const monthGrid = (iso: ISODate): ISODate[] => {
  const first = startOfMonth(iso);
  const start = startOfWeek(first);
  const last = addDays(addMonths(first, 1), -1);
  const days: ISODate[] = [];
  for (let d = start; d <= last || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d);
  return days;
};

// "9", "9:30", "930" + AM/PM -> "HH:mm"; empty -> undefined
export const parse12h = (text: string, meridiem: "AM" | "PM"): Time | undefined => {
  const digits = text.replace(/[^0-9:]/g, "");
  if (!digits) return undefined;
  let h: number;
  let m: number;
  if (digits.includes(":")) [h, m] = digits.split(":").map((x) => Number(x || 0));
  else if (digits.length <= 2) [h, m] = [Number(digits), 0];
  else [h, m] = [Number(digits.slice(0, -2)), Number(digits.slice(-2))];
  if (!(h >= 1 && h <= 12 && m >= 0 && m < 60)) return undefined;
  const h24 = (h % 12) + (meridiem === "PM" ? 12 : 0);
  return `${pad(h24)}:${pad(m)}`;
};

export const minutesOf = (t: Time) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
