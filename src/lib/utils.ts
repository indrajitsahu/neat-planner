import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// twMerge lets callers override component defaults (e.g. a Card's padding)
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const pct = (done: number, total: number) =>
  total === 0 ? 0 : Math.round((done / total) * 100);

// One width for header rows, main and footer so every edge lines up
export const SHELL = "mx-auto w-full max-w-[1288px] px-3 sm:px-6";
