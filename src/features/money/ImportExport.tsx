"use client";

import { useMemo, useState } from "react";
import { Download, Upload, FileDown } from "lucide-react";
import { usePlanner } from "@/store";
import { EXPENSE_CATEGORIES, categoryMeta, guessCategory, type Range } from "@/lib/money";
import { formatAmount, useCurrency } from "@/lib/fx";
import { Select } from "@/components/Select";
import { fmt, toISO } from "@/lib/date";
import type { Expense, ExpenseCategory, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Field, Modal, PrimaryButton, Segmented } from "@/components/ui";

type Cell = string | number | boolean | null | undefined;
type Sheet = { name: string; rows: Cell[][] };
type DateFormat = "Auto" | "DD/MM" | "MM/DD";
type MapField = "date" | "amount" | "note" | "category";

const FIELDS: { key: MapField; label: string; required: boolean; hints: string[] }[] = [
  { key: "date", label: "Date", required: true, hints: ["date", "day", "when"] },
  { key: "amount", label: "Amount", required: true, hints: ["amount", "amt", "value", "cost", "price", "debit", "spent", "total"] },
  { key: "note", label: "Note / description", required: false, hints: ["note", "desc", "detail", "item", "what", "memo", "narration", "particular"] },
  { key: "category", label: "Category", required: false, hints: ["categ", "type", "group", "tag"] },
];

const pad = (n: number) => String(n).padStart(2, "0");

function parseAmount(v: Cell): number | undefined {
  if (typeof v === "number") return Math.abs(v);
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  if (!s) return undefined;
  const n = Number(s.replace(/[()]/g, "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) && n !== 0 ? Math.abs(n) : undefined;
}

function parseDate(v: Cell, format: DateFormat, preferDmy: boolean, serialToISO: (n: number) => ISODate | undefined): ISODate | undefined {
  if (typeof v === "number") return serialToISO(v);
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) return valid(+iso[1], +iso[2], +iso[3]);
  const parts = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (parts) {
    const a = +parts[1];
    const b = +parts[2];
    const y = parts[3].length === 2 ? 2000 + +parts[3] : +parts[3];
    const dmy = format === "DD/MM" || (format === "Auto" && (a > 12 || (b <= 12 && preferDmy)));
    return dmy ? valid(y, b, a) : valid(y, a, b);
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? undefined : toISO(new Date(t));
}

function valid(y: number, m: number, d: number): ISODate | undefined {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : undefined;
}

export function ImportExportModal({ open, onClose, range }: { open: boolean; onClose: () => void; range: Range }) {
  const [tab, setTab] = useState<"Import" | "Export">("Import");
  return (
    <Modal open={open} onClose={onClose} title="Import / Export" width="max-w-2xl">
      <div className="mb-5">
        <Segmented value={tab} options={["Import", "Export"] as const} onChange={setTab} />
      </div>
      {tab === "Import" ? <ImportPane onDone={onClose} /> : <ExportPane range={range} />}
    </Modal>
  );
}

function ImportPane({ onDone }: { onDone: () => void }) {
  const { currency, toBase } = useCurrency();
  const importExpenses = usePlanner((s) => s.importExpenses);
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [hasHeader, setHasHeader] = useState(true);
  const [mapping, setMapping] = useState<Record<MapField, number>>({ date: -1, amount: -1, note: -1, category: -1 });
  const [dateFormat, setDateFormat] = useState<DateFormat>("Auto");
  const [fallback, setFallback] = useState<ExpenseCategory>("other");
  const [error, setError] = useState("");
  const [serialToISO, setSerialToISO] = useState<(n: number) => ISODate | undefined>(() => () => undefined);

  const sheet = sheets[sheetIdx];
  const width = sheet ? Math.max(0, ...sheet.rows.slice(0, 50).map((r) => r.length)) : 0;
  const headers = sheet
    ? Array.from({ length: width }, (_, i) => (hasHeader ? String(sheet.rows[0]?.[i] ?? "").trim() : "") || `Column ${i + 1}`)
    : [];

  const autoMap = (s: Sheet, header: boolean) => {
    const w = Math.max(0, ...s.rows.slice(0, 50).map((r) => r.length));
    const names = Array.from({ length: w }, (_, i) => (header ? String(s.rows[0]?.[i] ?? "") : "").toLowerCase());
    const used = new Set<number>();
    const next = { date: -1, amount: -1, note: -1, category: -1 } as Record<MapField, number>;
    for (const f of FIELDS) {
      const idx = names.findIndex((n, i) => !used.has(i) && f.hints.some((h) => n.includes(h)));
      if (idx >= 0) {
        next[f.key] = idx;
        used.add(idx);
      }
    }
    setMapping(next);
  };

  const onFile = async (file: File) => {
    setError("");
    if (!/\.(xlsx|xls|csv)$/i.test(file.name) || file.size > 5 * 1024 * 1024) return setError("Use an .xlsx, .xls or .csv file under 5 MB.");
    try {
      const XLSX = await import("xlsx");
      const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
      // CSV is read raw so date strings are not reinterpreted as US dates
      const wb = isCsv
        ? XLSX.read(await file.text(), { type: "string", raw: true })
        : XLSX.read(await file.arrayBuffer(), { type: "array" });
      const parsed: Sheet[] = wb.SheetNames.map((name) => ({
        name,
        rows: XLSX.utils
          .sheet_to_json<Cell[]>(wb.Sheets[name], { header: 1, raw: true, blankrows: false, defval: null })
          .filter((r) => r.some((c) => c !== null && String(c).trim() !== "")),
      })).filter((s) => s.rows.length > 0);
      if (parsed.length === 0) return setError("That file has no rows to import.");
      setSerialToISO(() => (n: number) => {
        const d = XLSX.SSF.parse_date_code(n);
        return d ? valid(d.y, d.m, d.d) : undefined;
      });
      setFileName(file.name);
      setSheets(parsed);
      setSheetIdx(0);
      autoMap(parsed[0], true);
    } catch {
      setError("Could not read that file. Use .xlsx, .xls or .csv.");
    }
  };

  const parsedRows = useMemo(() => {
    if (!sheet) return [];
    const body = hasHeader ? sheet.rows.slice(1) : sheet.rows;
    return body.map((r) => {
      const date = mapping.date >= 0 ? parseDate(r[mapping.date], dateFormat, currency === "INR", serialToISO) : undefined;
      const amount = mapping.amount >= 0 ? parseAmount(r[mapping.amount]) : undefined;
      const note = mapping.note >= 0 && r[mapping.note] != null ? String(r[mapping.note]).trim() || undefined : undefined;
      const category =
        mapping.category >= 0 ? guessCategory(String(r[mapping.category] ?? ""), fallback) : guessCategory(note ?? "", fallback);
      return { date, amount, note, category, ok: Boolean(date && amount) };
    });
  }, [sheet, hasHeader, mapping, dateFormat, currency, fallback, serialToISO]);
  const valid_ = parsedRows.filter((r) => r.ok);

  // A ready-to-fill workbook in exactly the format the importer auto-maps
  const downloadDemo = async () => {
    const XLSX = await import("xlsx");
    const day = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const usd = currency === "USD";
    const rows = [
      { Date: day(6), Category: "Groceries", Amount: usd ? 24.5 : 1850, Note: "Weekly vegetables" },
      { Date: day(5), Category: "Fuel / Gas", Amount: usd ? 30 : 2200, Note: "Petrol" },
      { Date: day(3), Category: "Fun & entertainment", Amount: usd ? 12.99 : 799, Note: "Movie night" },
      { Date: day(1), Category: "Bills & subscriptions", Amount: usd ? 9.99 : 649, Note: "Streaming" },
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows, { header: ["Date", "Category", "Amount", "Note"] });
    ws["!cols"] = [{ wch: 12 }, { wch: 22 }, { wch: 10 }, { wch: 28 }];
    XLSX.utils.book_append_sheet(wb, ws, "Expenses");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(EXPENSE_CATEGORIES.map((c) => ({ Category: c.label }))), "Categories");
    XLSX.writeFile(wb, "neat-planner-expenses-template.xlsx");
  };

  if (!sheet) {
    return (
      <div className="space-y-4">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-line p-10 text-center transition hover:border-ink-faint">
          <Upload size={22} className="text-ink-soft" />
          <span className="text-sm font-medium">Choose an Excel or CSV file</span>
          <span className="text-xs text-ink-faint">.xlsx, .xls or .csv with a date and an amount column</span>
          <input type="file" accept=".xlsx,.xls,.csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="space-y-3 rounded-2xl bg-track/60 p-4 text-sm">
          <p className="font-medium">Expected columns (first row = column names)</p>
          <ul className="space-y-1 text-xs text-ink-soft">
            <li>
              <span className="font-semibold text-ink">Date</span> - 2026-12-01 or 01/12/2026
            </li>
            <li>
              <span className="font-semibold text-ink">Category</span> - {EXPENSE_CATEGORIES.map((c) => c.label).join(", ")}
            </li>
            <li>
              <span className="font-semibold text-ink">Amount</span> - a number in {currency}, e.g. 450 or 1299.50
            </li>
            <li>
              <span className="font-semibold text-ink">Note</span> - optional description
            </li>
          </ul>
          <button
            type="button"
            onClick={downloadDemo}
            className="flex h-9 items-center gap-1.5 rounded-full bg-inverse px-3.5 text-[13px] font-semibold text-on-inverse"
          >
            <FileDown size={14} /> Download Demo Excel (.xlsx)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{fileName}</span>
        <button type="button" onClick={() => setSheets([])} className="text-xs text-ink-soft underline underline-offset-2">
          Choose another file
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {sheets.length > 1 && (
          <Field label="Sheet">
            <Select
              ariaLabel="Sheet"
              value={String(sheetIdx)}
              onChange={(v) => {
                const i = Number(v);
                setSheetIdx(i);
                autoMap(sheets[i], hasHeader);
              }}
              options={sheets.map((s, i) => ({ value: String(i), label: `${s.name} (${s.rows.length} rows)` }))}
            />
          </Field>
        )}
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
          <input
            type="checkbox"
            checked={hasHeader}
            onChange={(e) => {
              setHasHeader(e.target.checked);
              autoMap(sheet, e.target.checked);
            }}
            className="size-4 accent-[var(--accent)]"
          />
          First row is column names
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <Field key={f.key} label={`${f.label}${f.required ? "" : " (optional)"}`}>
            <Select
              ariaLabel={f.label}
              value={String(mapping[f.key])}
              onChange={(v) => setMapping((m) => ({ ...m, [f.key]: Number(v) }))}
              className={cn(f.required && mapping[f.key] < 0 && "border-danger")}
              options={[
                { value: "-1", label: f.required ? "Choose a column" : "None" },
                ...headers.map((h, i) => ({ value: String(i), label: String(h) })),
              ]}
            />
          </Field>
        ))}
        <Field label="Date format">
          <Select
            ariaLabel="Date format"
            value={dateFormat}
            onChange={setDateFormat}
            options={[
              { value: "Auto", label: "Auto detect" },
              { value: "DD/MM", label: "Day first (31/12/2026)" },
              { value: "MM/DD", label: "Month first (12/31/2026)" },
            ]}
          />
        </Field>
        <Field label="Category when not recognised">
          <Select
            ariaLabel="Category when not recognised"
            value={fallback}
            onChange={setFallback}
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c.key, label: c.label, dot: c.color }))}
          />
        </Field>
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-ink-soft">
          Preview - {valid_.length} of {parsedRows.length} rows ready
          {parsedRows.length > valid_.length && `, ${parsedRows.length - valid_.length} skipped (missing date or amount)`}
        </p>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-track/60 text-ink-soft">
              <tr>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Amount</th>
                <th className="px-3 py-2 font-medium">Note</th>
                <th className="px-3 py-2 font-medium">Category</th>
              </tr>
            </thead>
            <tbody>
              {parsedRows.slice(0, 6).map((r, i) => (
                <tr key={i} className={cn("border-t border-line", !r.ok && "text-danger/80")}>
                  <td className="px-3 py-2 tabular-nums">{r.date ? fmt(r.date, { month: "short", day: "numeric", year: "numeric" }) : "?"}</td>
                  <td className="px-3 py-2 tabular-nums">{r.amount !== undefined ? formatAmount(r.amount, currency) : "?"}</td>
                  <td className="max-w-48 truncate px-3 py-2">{r.note ?? "-"}</td>
                  <td className="px-3 py-2">{categoryMeta(r.category).label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <PrimaryButton
        type="button"
        disabled={valid_.length === 0}
        onClick={() => {
          importExpenses(
            valid_.map((r) => ({ date: r.date!, amount: toBase(r.amount!), note: r.note, category: r.category }) satisfies Omit<Expense, "id">),
          );
          onDone();
        }}
      >
        Import {valid_.length} expense{valid_.length === 1 ? "" : "s"}
      </PrimaryButton>
    </div>
  );
}

function ExportPane({ range }: { range: Range }) {
  const expenses = usePlanner((s) => s.expenses);
  const bills = usePlanner((s) => s.bills);
  const incomes = usePlanner((s) => s.incomes);
  const [scope, setScope] = useState<"This period" | "All time">("This period");
  const { toDisplay } = useCurrency();
  const [busy, setBusy] = useState(false);

  const inScope = <T extends { date: ISODate }>(list: T[]) =>
    scope === "All time" ? list : list.filter((x) => x.date >= range.start && x.date <= range.end);
  const exp = inScope(expenses).sort((a, b) => a.date.localeCompare(b.date));
  const inc = inScope(incomes).sort((a, b) => a.date.localeCompare(b.date));
  const suffix = scope === "All time" ? "all" : `${range.start}_to_${range.end}`;

  const download = async (kind: "xlsx" | "csv") => {
    setBusy(true);
    const XLSX = await import("xlsx");
    const expRows = exp.map((e) => ({ Date: e.date, Amount: toDisplay(e.amount), Note: e.note ?? "", Category: categoryMeta(e.category).label }));
    if (kind === "csv") {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), "Expenses");
      XLSX.writeFile(wb, `expenses_${suffix}.csv`, { bookType: "csv" });
    } else {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), "Expenses");
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          bills.map((b) => ({ Bill: b.name, Amount: toDisplay(b.amount), "Due day": b.dueDay, Category: categoryMeta(b.category).label, "Paid months": b.paidMonths.join(", ") })),
        ),
        "Bills",
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(inc.map((i) => ({ Date: i.date, Source: i.source, Label: i.label, Amount: toDisplay(i.amount) }))),
        "Income",
      );
      XLSX.writeFile(wb, `money_${suffix}.xlsx`);
    }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      <Segmented value={scope} options={["This period", "All time"] as const} onChange={setScope} />
      <p className="text-sm text-ink-soft">
        {exp.length} expenses and {inc.length} income entries
        {scope === "This period" && ` from ${fmt(range.start, { month: "short", day: "numeric" })} to ${fmt(range.end, { month: "short", day: "numeric" })}`}.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => download("xlsx")}
          className="flex items-center gap-3 rounded-2xl bg-track/60 p-4 text-left transition hover:bg-track disabled:opacity-50"
        >
          <Download size={18} />
          <span>
            <span className="block text-sm font-semibold">Excel workbook</span>
            <span className="text-xs text-ink-soft">Expenses, Bills and Income sheets</span>
          </span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => download("csv")}
          className="flex items-center gap-3 rounded-2xl bg-track/60 p-4 text-left transition hover:bg-track disabled:opacity-50"
        >
          <Download size={18} />
          <span>
            <span className="block text-sm font-semibold">Expenses CSV</span>
            <span className="text-xs text-ink-soft">Date, Amount, Note, Category</span>
          </span>
        </button>
      </div>
      <p className="text-xs text-ink-faint">Exports use the same columns the importer recognises, so a file can round-trip.</p>
    </div>
  );
}
