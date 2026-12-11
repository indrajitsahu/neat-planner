"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileSpreadsheet, Plus } from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCurrency } from "@/lib/fx";
import { DailyTrend } from "./DailyTrend";
import { Select } from "@/components/Select";
import { usePlanner } from "@/store";
import { useDraft } from "@/store/hooks";
import { addDays, addMonths, fmt, startOfMonth, todayISO, weekDays, weekRangeLabel } from "@/lib/date";
import {
  EXPENSE_CATEGORIES,
  billsInRange,
  categoryMeta,
  monthKey,
  round2,
  sum,
  type Range,
} from "@/lib/money";
import type { ExpenseCategory, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Card,
  CardHeader,
  CheckCircle,
  Chip,
  Collapse,
  DateNav,
  IconButton,
  PrimaryButton,
  RowMenu,
  Segmented,
  Strike,
  inputCls,
} from "@/components/ui";
import { ImportExportModal } from "./ImportExport";
import { ReminderBell } from "@/features/reminders/Reminders";

function useMoney(range: Range) {
  const expenses = usePlanner((s) => s.expenses);
  const bills = usePlanner((s) => s.bills);
  const incomes = usePlanner((s) => s.incomes);
  return useMemo(() => {
    const inRange = (d: ISODate) => d >= range.start && d <= range.end;
    const exp = expenses.filter((e) => inRange(e.date)).sort((a, b) => b.date.localeCompare(a.date));
    const inc = incomes.filter((i) => inRange(i.date)).sort((a, b) => b.date.localeCompare(a.date));
    const billOcc = billsInRange(bills, range);
    const spending = sum(exp.map((e) => e.amount));
    const billsTotal = sum(billOcc.map((o) => o.bill.amount));
    const income = sum(inc.map((i) => i.amount));
    const bySource = new Map<string, number>();
    for (const i of inc) bySource.set(i.source, round2((bySource.get(i.source) ?? 0) + i.amount));
    const byCategory = new Map<ExpenseCategory, number>();
    for (const e of exp) byCategory.set(e.category, round2((byCategory.get(e.category) ?? 0) + e.amount));
    for (const o of billOcc) byCategory.set(o.bill.category, round2((byCategory.get(o.bill.category) ?? 0) + o.bill.amount));
    const categories = [...byCategory.entries()]
      .map(([key, amount]) => ({ ...categoryMeta(key), amount }))
      .sort((a, b) => b.amount - a.amount);
    const spent = round2(spending + billsTotal);
    return { exp, inc, billOcc, spending, billsTotal, income, spent, left: round2(income - spent), bySource, categories };
  }, [expenses, bills, incomes, range]);
}

export function MoneyView() {
  const date = usePlanner((s) => s.selectedDate);
  const setDate = usePlanner((s) => s.setSelectedDate);
  const { money } = useCurrency();
  const [mode, setMode] = useState<"Month" | "Week">("Month");
  const [ioOpen, setIoOpen] = useState(false);
  const clearMoney = usePlanner((s) => s.clearMoney);
  const today = todayISO();

  const range = useMemo<Range>(() => {
    if (mode === "Week") {
      const days = weekDays(date);
      return { start: days[0], end: days[6] };
    }
    const start = startOfMonth(date);
    return { start, end: addDays(addMonths(start, 1), -1) };
  }, [mode, date]);
  const m = useMoney(range);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={mode} options={["Month", "Week"] as const} onChange={setMode} />
        <DateNav
          label={mode === "Month" ? fmt(range.start, { month: "long", year: "numeric" }) : weekRangeLabel(date)}
          onPrev={() => setDate(mode === "Month" ? addMonths(date, -1) : addDays(date, -7))}
          onNext={() => setDate(mode === "Month" ? addMonths(date, 1) : addDays(date, 7))}
          onToday={() => setDate(today)}
          todayLabel={mode === "Month" ? "This month" : "This week"}
          isToday={today >= range.start && today <= range.end}
        />
        <button
          type="button"
          onClick={() => setIoOpen(true)}
          className="glass-strong ml-auto flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium"
        >
          <FileSpreadsheet size={15} /> Import / Export
        </button>
        <RowMenu
          items={[
            {
              label: "Clear all money data",
              danger: true,
              onClick: () =>
                window.confirm("Delete all expenses, bills and income (including the sample data)? Export first if you want a copy.") &&
                clearMoney(),
            },
          ]}
        />
      </div>

      <Overview m={m} mode={mode} money={money} />

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <SpendingCard range={range} m={m} money={money} />
        <BillsCard m={m} money={money} />
        <IncomeCard range={range} m={m} money={money} />
      </div>

      <WhereItWent m={m} money={money} />

      <ImportExportModal open={ioOpen} onClose={() => setIoOpen(false)} range={range} />
    </div>
  );
}

type M = ReturnType<typeof useMoney>;
type Money = (n: number) => string;

function Overview({ m, mode, money }: { m: M; mode: "Month" | "Week"; money: Money }) {
  const scale = Math.max(m.income, m.spent, 1);
  const cards = [
    ...[...m.bySource.entries()].map(([label, v]) => ({ label, value: v })),
    { label: "Bills", value: m.billsTotal },
    { label: "Spending", value: m.spending },
  ];
  return (
    <Card className="grid gap-6 lg:grid-cols-[auto_1fr] lg:items-center lg:gap-10">
      <div>
        <p className="text-sm text-ink-soft">Left this {mode === "Month" ? "month" : "week"}</p>
        <p className={cn("mt-1 text-5xl font-semibold tracking-tight tabular-nums sm:text-6xl", m.left < 0 && "text-danger")}>
          {money(m.left)}
        </p>
        <p className="mt-2 text-sm text-ink-soft tabular-nums">
          Income {money(m.income)} - spent {money(m.spent)}
        </p>
      </div>
      <div className="min-w-0 space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {cards.map((c) => (
            <div key={c.label} className="glass-strong rounded-2xl p-3">
              <p className="truncate text-xs text-ink-soft">{c.label}</p>
              <p className="mt-1 truncate text-base font-semibold tabular-nums sm:text-lg">{money(c.value)}</p>
            </div>
          ))}
        </div>
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-track" role="img" aria-label="Spending by category relative to income">
          {m.categories.map((c) => (
            <motion.div
              key={c.key}
              title={`${c.label}: ${money(c.amount)}`}
              initial={{ width: 0 }}
              animate={{ width: `${(c.amount / scale) * 100}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 22 }}
              style={{ background: c.color }}
              className="h-full border-r-2 border-[var(--glass-strong)] last:border-r-0"
            />
          ))}
          {m.left > 0 && (
            <div
              title={`Left: ${money(m.left)}`}
              className="h-full flex-1"
              style={{ background: "repeating-linear-gradient(135deg, var(--track) 0 6px, transparent 6px 12px)" }}
            />
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
          {m.categories.map((c) => (
            <span key={c.key} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: c.color }} />
              {c.label} {money(c.amount)}
            </span>
          ))}
          {m.left > 0 && <span>Left {money(m.left)}</span>}
        </div>
      </div>
    </Card>
  );
}

function SpendingCard({ range, m, money }: { range: Range; m: M; money: Money }) {
  const add = usePlanner((s) => s.addExpense);
  const update = usePlanner((s) => s.updateExpense);
  const del = usePlanner((s) => s.deleteExpense);
  const today = todayISO();
  const defaultDate = today >= range.start && today <= range.end ? today : range.start;
  const [amount, setAmount] = useDraft("expense-amount");
  const [note, setNote] = useDraft("expense-note");
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState<ExpenseCategory>("groceries");
  const [editingId, setEditingId] = useState<string | null>(null);
  const { toBase, toDisplay } = useCurrency();

  return (
    <Card>
      <CardHeader title="Spending" meta={money(m.spending)} />
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const value = Number(amount);
          if (!(value > 0)) return;
          add({ amount: toBase(value), note: note.trim() || undefined, date, category });
          setAmount("");
          setNote("");
        }}
      >
        <div className="flex gap-2">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            aria-label="Amount"
            className={cn(inputCls, "w-28")}
          />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What for (optional)" aria-label="Note" className={inputCls} />
        </div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" required className={inputCls} />
        <div className="flex flex-wrap gap-1.5">
          {EXPENSE_CATEGORIES.map((c) => (
            <Chip key={c.key} color={c.color} active={category === c.key} onClick={() => setCategory(c.key)}>
              {c.label}
            </Chip>
          ))}
        </div>
        <PrimaryButton type="submit" disabled={!(Number(amount) > 0)}>
          Add expense
        </PrimaryButton>
      </form>

      <ul className="mt-4">
        <AnimatePresence initial={false}>
          {m.exp.map((e) => {
            const c = categoryMeta(e.category);
            return (
              <motion.li
                key={e.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0"
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} />
                {editingId === e.id ? (
                  <form
                    className="flex flex-1 gap-1.5"
                    onSubmit={(ev) => {
                      ev.preventDefault();
                      const f = new FormData(ev.currentTarget);
                      const value = Number(f.get("amount"));
                      if (value > 0) update(e.id, { amount: toBase(value), note: String(f.get("note")).trim() || undefined });
                      setEditingId(null);
                    }}
                  >
                    <input name="amount" type="number" step="0.01" defaultValue={toDisplay(e.amount)} autoFocus className={cn(inputCls, "h-8 w-24")} />
                    <input name="note" defaultValue={e.note} placeholder="Note" className={cn(inputCls, "h-8")} />
                    <button type="submit" className="h-8 rounded-lg bg-inverse px-2.5 text-xs font-semibold text-on-inverse">
                      Save
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{e.note ?? c.label}</p>
                      <p className="text-xs text-ink-faint">
                        {c.label} - {fmt(e.date, { month: "short", day: "numeric" })}
                      </p>
                    </div>
                    <span className="text-sm font-medium tabular-nums">{money(e.amount)}</span>
                  </>
                )}
                <RowMenu
                  items={[
                    { label: "Edit", onClick: () => setEditingId(e.id) },
                    { label: "Delete", danger: true, onClick: () => del(e.id) },
                  ]}
                />
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {m.exp.length === 0 && <p className="mt-4 text-sm text-ink-faint">No expenses in this period yet.</p>}
    </Card>
  );
}

function BillsCard({ m, money }: { m: M; money: Money }) {
  const toggle = usePlanner((s) => s.toggleBillPaid);
  const del = usePlanner((s) => s.deleteBill);
  const add = usePlanner((s) => s.addBill);
  const [open, setOpen] = useState(false);
  const { toBase } = useCurrency();
  const today = todayISO();
  const paid = m.billOcc.filter((o) => o.bill.paidMonths.includes(o.month)).length;

  return (
    <Card>
      <CardHeader
        title="Monthly bills"
        meta={`${paid}/${m.billOcc.length} paid - ${money(m.billsTotal)}`}
        action={
          <IconButton aria-label="Add bill" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <Plus size={16} className={open ? "rotate-45 transition" : "transition"} />
          </IconButton>
        }
      />
      <Collapse open={open}>
        <form
          className="mb-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const name = String(f.get("name")).trim();
            const amount = Number(f.get("amount"));
            const dueDay = Number(f.get("dueDay"));
            if (!name || !(amount > 0) || !(dueDay >= 1 && dueDay <= 31)) return;
            add({ name, amount: toBase(amount), dueDay, category: f.get("category") as ExpenseCategory });
            e.currentTarget.reset();
            setOpen(false);
          }}
        >
          <input name="name" autoFocus placeholder="Bill name" aria-label="Bill name" className={inputCls} />
          <div className="flex gap-2">
            <input name="amount" type="number" min="0" step="0.01" placeholder="Amount" aria-label="Amount" className={inputCls} />
            <input name="dueDay" type="number" min={1} max={31} placeholder="Due day" aria-label="Due day of month" className={cn(inputCls, "w-24")} />
          </div>
          <div className="flex gap-2">
            <Select
              name="category"
              defaultValue="bills"
              ariaLabel="Category"
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c.key, label: c.label, dot: c.color }))}
            />
            <button type="submit" className="h-10 shrink-0 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse">
              Add
            </button>
          </div>
        </form>
      </Collapse>
      <ul>
        {m.billOcc.map(({ bill, month, due }) => {
          const isPaid = bill.paidMonths.includes(month);
          const overdue = !isPaid && due < today;
          const c = categoryMeta(bill.category);
          return (
            <li key={bill.id + month} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
              <CheckCircle state={isPaid ? "done" : "empty"} label={`Mark ${bill.name} paid`} onClick={() => toggle(bill.id, monthKey(due))} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  <Strike on={isPaid}>{bill.name}</Strike>
                </p>
                <p className="flex items-center gap-1.5 text-xs text-ink-faint">
                  <span className="size-1.5 rounded-full" style={{ background: c.color }} />
                  <span className="truncate">{c.label}</span>
                  <span className={cn(overdue && "font-medium text-danger")}>
                    - {overdue ? "Overdue" : "Due"} {fmt(due, { month: "short", day: "numeric" })}
                  </span>
                </p>
              </div>
              <span className="text-sm font-medium tabular-nums">{money(bill.amount)}</span>
              <ReminderBell tab="money" itemId={bill.id} title={`Pay ${bill.name}`} />
              <RowMenu
                items={[
                  {
                    label: "Delete bill",
                    danger: true,
                    onClick: () => window.confirm(`Delete the recurring bill "${bill.name}"?`) && del(bill.id),
                  },
                ]}
              />
            </li>
          );
        })}
      </ul>
      {m.billOcc.length === 0 && <p className="text-sm text-ink-faint">No bills due in this period.</p>}
    </Card>
  );
}

function IncomeCard({ range, m, money }: { range: Range; m: M; money: Money }) {
  const incomes = usePlanner((s) => s.incomes);
  const add = usePlanner((s) => s.addIncome);
  const update = usePlanner((s) => s.updateIncome);
  const del = usePlanner((s) => s.deleteIncome);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const sources = [...new Set(incomes.map((i) => i.source))];
  const { toBase, toDisplay } = useCurrency();
  const today = todayISO();

  return (
    <Card>
      <CardHeader
        title="Income"
        meta={money(m.income)}
        action={
          <IconButton aria-label="Add income" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <Plus size={16} className={open ? "rotate-45 transition" : "transition"} />
          </IconButton>
        }
      />
      <Collapse open={open}>
        <form
          className="mb-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const source = String(f.get("source")).trim();
            const amount = Number(f.get("amount"));
            if (!source || !(amount > 0)) return;
            add({ source, label: String(f.get("label")).trim() || "Income", amount: toBase(amount), date: String(f.get("date")) });
            e.currentTarget.reset();
            setOpen(false);
          }}
        >
          <div className="flex gap-2">
            <input name="source" list="income-sources" autoFocus placeholder="Who / source" aria-label="Source" className={inputCls} />
            <input name="label" placeholder="Paycheck" aria-label="Label" className={inputCls} />
          </div>
          <datalist id="income-sources">
            {sources.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <div className="flex gap-2">
            <input name="amount" type="number" min="0" step="0.01" placeholder="Amount" aria-label="Amount" className={inputCls} />
            <input
              name="date"
              type="date"
              defaultValue={today >= range.start && today <= range.end ? today : range.start}
              required
              aria-label="Date"
              className={inputCls}
            />
          </div>
          <PrimaryButton type="submit" className="h-10">
            Add income
          </PrimaryButton>
        </form>
      </Collapse>
      <ul>
        {m.inc.map((i) =>
          editingId === i.id ? (
            <li key={i.id} className="border-b border-line py-2.5 last:border-b-0">
              <form
                className="space-y-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const source = String(f.get("source")).trim();
                  const amount = Number(f.get("amount"));
                  if (source && amount > 0)
                    update(i.id, {
                      source,
                      label: String(f.get("label")).trim() || "Income",
                      amount: toBase(amount),
                      date: String(f.get("date")) || i.date,
                    });
                  setEditingId(null);
                }}
              >
                <div className="flex gap-1.5">
                  <input name="source" list="income-sources" defaultValue={i.source} autoFocus aria-label="Source" className={cn(inputCls, "h-8")} />
                  <input name="label" defaultValue={i.label} aria-label="Label" className={cn(inputCls, "h-8")} />
                </div>
                <div className="flex gap-1.5">
                  <input name="amount" type="number" min="0" step="0.01" defaultValue={toDisplay(i.amount)} aria-label="Amount" className={cn(inputCls, "h-8")} />
                  <input name="date" type="date" defaultValue={i.date} aria-label="Date" className={cn(inputCls, "h-8")} />
                </div>
                <div className="flex gap-1.5">
                  <button type="submit" className="h-8 rounded-lg bg-inverse px-3 text-xs font-semibold text-on-inverse">
                    Save
                  </button>
                  <button type="button" onClick={() => setEditingId(null)} className="h-8 px-2 text-xs text-ink-soft">
                    Cancel
                  </button>
                </div>
              </form>
            </li>
          ) : (
            <li key={i.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
              <span className="max-w-24 shrink-0 truncate rounded-full bg-track px-2.5 py-1 text-[11px] font-medium text-ink-soft">{i.source}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{i.label}</p>
                <p className="text-xs text-ink-faint">{fmt(i.date, { weekday: "short", month: "short", day: "numeric" })}</p>
              </div>
              <span className="text-sm font-medium tabular-nums">{money(i.amount)}</span>
              <RowMenu
                items={[
                  { label: "Edit", onClick: () => setEditingId(i.id) },
                  { label: "Delete", danger: true, onClick: () => del(i.id) },
                ]}
              />
            </li>
          ),
        )}
      </ul>
      {m.inc.length === 0 && <p className="text-sm text-ink-faint">No income in this period.</p>}
    </Card>
  );
}

function WhereItWent({ m, money }: { m: M; money: Money }) {
  const [chart, setChart] = useState<"Donut" | "Bars" | "Daily trend">("Donut");
  const data = m.categories.map((c) => ({ name: c.label, value: c.amount, color: c.color }));
  const tooltip = (
    <Tooltip
      formatter={(v) => money(Number(v))}
      contentStyle={{
        background: "var(--glass-strong)",
        border: "1px solid var(--glass-border)",
        borderRadius: 14,
        backdropFilter: "blur(20px)",
        color: "var(--ink)",
        fontSize: 12,
      }}
      itemStyle={{ color: "var(--ink)" }}
      cursor={{ fill: "var(--track)" }}
    />
  );

  return (
    <Card>
      <CardHeader title="Where it went" action={<Segmented value={chart} options={["Donut", "Bars", "Daily trend"] as const} onChange={setChart} />} />
      {chart === "Daily trend" ? (
        <DailyTrend />
      ) : data.length === 0 ? (
        <p className="text-sm text-ink-faint">Nothing spent in this period.</p>
      ) : (
        <div className="grid items-center gap-6 md:grid-cols-[1fr_1.2fr]">
          <ul className="space-y-2.5">
            {m.categories.map((c) => (
              <li key={c.key} className="space-y-1">
                <div className="flex items-center gap-2 text-sm">
                  <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                  <span className="flex-1">{c.label}</span>
                  <span className="font-medium tabular-nums">{money(c.amount)}</span>
                  <span className="w-10 text-right text-xs text-ink-faint tabular-nums">{Math.round((c.amount / m.spent) * 100)}%</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-track">
                  <div className="h-full rounded-full" style={{ width: `${(c.amount / m.spent) * 100}%`, background: c.color }} />
                </div>
              </li>
            ))}
          </ul>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              {chart === "Donut" ? (
                <PieChart>
                  <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="88%" paddingAngle={2} stroke="none">
                    {data.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Pie>
                  {tooltip}
                </PieChart>
              ) : (
                <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fill: "var(--ink-soft)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={18}>
                    {data.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Bar>
                  {tooltip}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </Card>
  );
}
