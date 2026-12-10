import { addDays, fromISO, toISO } from "./date";
import type { Bill, Currency, ExpenseCategory, ISODate } from "./types";

export const EXPENSE_CATEGORIES: { key: ExpenseCategory; label: string; color: string; keywords: string[] }[] = [
  { key: "groceries", label: "Groceries", color: "#6fa86b", keywords: ["grocer", "food", "supermarket", "vegetable"] },
  { key: "rent", label: "Rent", color: "#5b8fd6", keywords: ["rent", "housing", "mortgage"] },
  { key: "fuel", label: "Fuel / Gas", color: "#e07b4f", keywords: ["fuel", "gas", "petrol", "diesel"] },
  { key: "bills", label: "Bills & subscriptions", color: "#8367d1", keywords: ["bill", "subscri", "utility", "electric", "internet", "phone", "netflix"] },
  { key: "loans", label: "Loans & credit cards", color: "#4ba3a0", keywords: ["loan", "credit", "emi", "card"] },
  { key: "fun", label: "Fun & entertainment", color: "#d9a93f", keywords: ["fun", "entertain", "movie", "restaurant", "dining", "travel"] },
  { key: "clothes", label: "Clothes", color: "#d66f8c", keywords: ["cloth", "apparel", "shoe", "fashion"] },
  { key: "other", label: "Other", color: "#9b968f", keywords: [] },
];

export const categoryMeta = (k: ExpenseCategory) => EXPENSE_CATEGORIES.find((c) => c.key === k)!;

// Best-effort mapping of free text (e.g. an imported "Category" column) to a category
export const guessCategory = (text: string, fallback: ExpenseCategory): ExpenseCategory => {
  const t = text.toLowerCase().trim();
  if (!t) return fallback;
  const exact = EXPENSE_CATEGORIES.find((c) => c.key === t || c.label.toLowerCase() === t);
  if (exact) return exact.key;
  return EXPENSE_CATEGORIES.find((c) => c.keywords.some((k) => t.includes(k)))?.key ?? fallback;
};

export const formatMoney = (amount: number, currency: Currency, compact = false) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: compact || Number.isInteger(amount) ? 0 : 2,
  }).format(amount);

export const monthKey = (iso: ISODate) => iso.slice(0, 7);

// Due date of a bill within a given month, clamped to the month's length
export const billDueDate = (bill: Bill, month: string): ISODate => {
  const first = fromISO(`${month}-01`);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toISO(new Date(first.getFullYear(), first.getMonth(), Math.min(bill.dueDay, last)));
};

export interface Range {
  start: ISODate;
  end: ISODate;
}

// Bill occurrences (one per month) that fall inside a range
export const billsInRange = (bills: Bill[], range: Range) => {
  const months = new Set<string>();
  for (let d = range.start; d <= range.end; d = addDays(d, 1)) months.add(monthKey(d));
  return bills
    .flatMap((b) => [...months].map((m) => ({ bill: b, month: m, due: billDueDate(b, m) })))
    .filter((o) => o.due >= range.start && o.due <= range.end)
    .sort((a, b) => a.due.localeCompare(b.due));
};
