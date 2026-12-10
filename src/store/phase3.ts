import type { StoreApi } from "zustand";
import { uid } from "@/lib/utils";
import type {
  Bill,
  Expense,
  GroceryItem,
  GroceryList,
  Income,
  ISODate,
  NotePage,
  Rule,
  RuleCategory,
} from "@/lib/types";
import { addDays } from "@/lib/date";
import type { PlannerStore } from "./index";

type SetState = StoreApi<PlannerStore>["setState"];
type New<T> = Omit<T, "id">;

export const RESTOCK_LIST_ID = "selfcare-restock";

export interface Phase3Actions {
  // Groceries
  addGroceryList: (l: New<GroceryList>) => string;
  updateGroceryList: (id: string, patch: Partial<GroceryList>) => void;
  deleteGroceryList: (id: string) => void;
  addGroceryItem: (i: Omit<GroceryItem, "id" | "got">) => void;
  updateGroceryItem: (id: string, patch: Partial<GroceryItem>) => void;
  toggleGroceryItem: (id: string) => void;
  deleteGroceryItem: (id: string) => void;
  setMeal: (date: ISODate, slot: string, text: string) => void;
  copyMealsFromPreviousWeek: (weekStart: ISODate) => void;

  // Money
  addExpense: (e: New<Expense>) => void;
  importExpenses: (list: New<Expense>[]) => void;
  updateExpense: (id: string, patch: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  addBill: (b: Omit<Bill, "id" | "paidMonths">) => void;
  toggleBillPaid: (id: string, month: string) => void;
  deleteBill: (id: string) => void;
  addIncome: (i: New<Income>) => void;
  updateIncome: (id: string, patch: Partial<Income>) => void;
  deleteIncome: (id: string) => void;
  clearMoney: () => void;

  // Notebook
  addPage: () => string;
  updatePage: (id: string, patch: Partial<Omit<NotePage, "id">>) => void;
  deletePage: (id: string) => void;

  // Rules
  addRuleCategory: (c: New<RuleCategory>) => void;
  updateRuleCategory: (id: string, patch: Partial<RuleCategory>) => void;
  deleteRuleCategory: (id: string) => void;
  addRule: (r: Omit<Rule, "id" | "active">) => void;
  updateRule: (id: string, patch: Partial<Rule>) => void;
  deleteRule: (id: string) => void;
  reorderRules: (categoryId: string, ids: string[]) => void;
}

const patchById = <T extends { id: string }>(arr: T[], id: string, patch: Partial<T>) =>
  arr.map((x) => (x.id === id ? { ...x, ...patch } : x));

export const phase3Actions = (set: SetState): Phase3Actions => ({
  addGroceryList: (l) => {
    const id = uid();
    set((s) => ({ groceryLists: [...s.groceryLists, { ...l, id }] }));
    return id;
  },
  updateGroceryList: (id, patch) => set((s) => ({ groceryLists: patchById(s.groceryLists, id, patch) })),
  deleteGroceryList: (id) =>
    set((s) => ({
      groceryLists: s.groceryLists.filter((l) => l.id !== id),
      groceryItems: s.groceryItems.filter((i) => i.listId !== id),
    })),
  addGroceryItem: (i) => set((s) => ({ groceryItems: [...s.groceryItems, { ...i, id: uid(), got: false }] })),
  updateGroceryItem: (id, patch) => set((s) => ({ groceryItems: patchById(s.groceryItems, id, patch) })),
  // Getting a restock item clears the matching Self-care "to buy" badge
  toggleGroceryItem: (id) =>
    set((s) => {
      const item = s.groceryItems.find((i) => i.id === id);
      if (!item) return {};
      const got = !item.got;
      const restocked = got && item.listId === RESTOCK_LIST_ID;
      return {
        groceryItems: patchById(s.groceryItems, id, { got }),
        selfCareSteps: restocked
          ? s.selfCareSteps.map((st) =>
              st.product.toLowerCase() === item.name.toLowerCase() ? { ...st, toBuy: false } : st,
            )
          : s.selfCareSteps,
      };
    }),
  deleteGroceryItem: (id) => set((s) => ({ groceryItems: s.groceryItems.filter((i) => i.id !== id) })),
  setMeal: (date, slot, text) =>
    set((s) => {
      const rest = s.meals.filter((m) => !(m.date === date && m.slot === slot));
      const existing = s.meals.find((m) => m.date === date && m.slot === slot);
      return { meals: text.trim() ? [...rest, { id: existing?.id ?? uid(), date, slot, text: text.trim() }] : rest };
    }),
  copyMealsFromPreviousWeek: (weekStart) =>
    set((s) => {
      const prevStart = addDays(weekStart, -7);
      const prevEnd = addDays(weekStart, -1);
      const copies = s.meals
        .filter((m) => m.date >= prevStart && m.date <= prevEnd)
        .map((m) => ({ ...m, id: uid(), date: addDays(m.date, 7) }));
      const replaced = (m: { date: ISODate; slot: string }) => copies.some((c) => c.date === m.date && c.slot === m.slot);
      return { meals: [...s.meals.filter((m) => !replaced(m)), ...copies] };
    }),

  addExpense: (e) => set((s) => ({ expenses: [...s.expenses, { ...e, id: uid() }] })),
  importExpenses: (list) => set((s) => ({ expenses: [...s.expenses, ...list.map((e) => ({ ...e, id: uid() }))] })),
  updateExpense: (id, patch) => set((s) => ({ expenses: patchById(s.expenses, id, patch) })),
  deleteExpense: (id) => set((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) })),
  addBill: (b) => set((s) => ({ bills: [...s.bills, { ...b, id: uid(), paidMonths: [] }] })),
  toggleBillPaid: (id, month) =>
    set((s) => ({
      bills: s.bills.map((b) =>
        b.id === id
          ? {
              ...b,
              paidMonths: b.paidMonths.includes(month)
                ? b.paidMonths.filter((m) => m !== month)
                : [...b.paidMonths, month],
            }
          : b,
      ),
    })),
  deleteBill: (id) => set((s) => ({ bills: s.bills.filter((b) => b.id !== id) })),
  addIncome: (i) => set((s) => ({ incomes: [...s.incomes, { ...i, id: uid() }] })),
  updateIncome: (id, patch) => set((s) => ({ incomes: s.incomes.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
  deleteIncome: (id) => set((s) => ({ incomes: s.incomes.filter((i) => i.id !== id) })),
  clearMoney: () => set({ expenses: [], bills: [], incomes: [] }),

  addPage: () => {
    const id = uid();
    set((s) => ({ pages: [{ id, title: "Untitled", html: "", updatedAt: Date.now() }, ...s.pages] }));
    return id;
  },
  updatePage: (id, patch) =>
    set((s) => ({ pages: patchById(s.pages, id, { ...patch, updatedAt: Date.now() }) })),
  deletePage: (id) => set((s) => ({ pages: s.pages.filter((p) => p.id !== id) })),

  addRuleCategory: (c) => set((s) => ({ ruleCategories: [...s.ruleCategories, { ...c, id: uid() }] })),
  updateRuleCategory: (id, patch) => set((s) => ({ ruleCategories: patchById(s.ruleCategories, id, patch) })),
  deleteRuleCategory: (id) =>
    set((s) => ({
      ruleCategories: s.ruleCategories.filter((c) => c.id !== id),
      rules: s.rules.filter((r) => r.categoryId !== id),
    })),
  addRule: (r) => set((s) => ({ rules: [...s.rules, { ...r, id: uid(), active: true }] })),
  updateRule: (id, patch) => set((s) => ({ rules: patchById(s.rules, id, patch) })),
  deleteRule: (id) => set((s) => ({ rules: s.rules.filter((r) => r.id !== id) })),
  reorderRules: (categoryId, ids) =>
    set((s) => {
      const byId = new Map(s.rules.map((r) => [r.id, r]));
      return {
        rules: [...s.rules.filter((r) => r.categoryId !== categoryId), ...ids.map((id) => byId.get(id)!).filter(Boolean)],
      };
    }),
});
