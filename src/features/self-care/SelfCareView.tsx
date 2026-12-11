"use client";

import { useMemo, useState } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { usePlanner } from "@/store";
import { useProgressSource } from "@/store/hooks";
import { dayProgress } from "@/store/selectors";
import { addDays, fmt, todayISO, weekDays, weekRangeLabel } from "@/lib/date";
import type { ISODate, MoodLog, SelfCareSection, SelfCareStep } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Card,
  CardHeader,
  CheckCircle,
  Collapse,
  DateNav,
  IconButton,
  ProgressBar,
  ProgressRing,
  RowMenu,
  Strike,
  inputCls,
} from "@/components/ui";
import { MoodModal, closedMood, type MoodModalState } from "@/features/mood/MoodModal";
import { MoodTimeline, MoodWeek } from "@/features/mood/MoodTimeline";
import { ReminderBell } from "@/features/reminders/Reminders";
import { useTranslation } from "@/i18n";
import { NutritionAnalytics } from "@/features/nutrition/Nutrition";

const SECTION_COLORS = ["#e0a25e", "#d9a0a8", "#a3a09a", "#86ad83", "#7fa0c4"];

export function SelfCareView() {
  const steps = usePlanner((s) => s.selfCareSteps);
  const [tab, setTab] = useState<"Routine" | "Products">("Routine");
  const productCount = new Set(steps.map((s) => s.product.toLowerCase())).size;

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        <div className="glass inline-flex rounded-full p-1">
          {(["Routine", "Products"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={cn(
                "rounded-full px-4 py-1.5 text-[13px] font-medium transition",
                tab === t ? "bg-inverse text-on-inverse" : "text-ink-soft hover:text-ink",
              )}
            >
              {t}
              {t === "Products" && <span className="ml-1.5 opacity-60">{productCount}</span>}
            </button>
          ))}
        </div>
      </div>
      {tab === "Routine" ? <Routine /> : <Products />}
    </div>
  );
}

function Routine() {
  const date = usePlanner((s) => s.selectedDate);
  const sections = usePlanner((s) => s.selfCareSections);
  const addSection = usePlanner((s) => s.addSection);
  const [newSection, setNewSection] = useState("");

  return (
    <div className="space-y-4">
      <DayHeader date={date} />
      <ThemeWeekStrip date={date} />
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.map((sec) => (
          <SectionCard key={sec.id} section={sec} date={date} />
        ))}
        <Card className="border-dashed">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newSection.trim()) return;
              addSection({ name: newSection.trim(), color: SECTION_COLORS[sections.length % SECTION_COLORS.length] });
              setNewSection("");
            }}
          >
            <input
              value={newSection}
              onChange={(e) => setNewSection(e.target.value)}
              placeholder="New section, e.g. Body"
              aria-label="New section name"
              className={inputCls}
            />
            <IconButton type="submit" className="size-10" aria-label="Add section">
              <Plus size={16} />
            </IconButton>
          </form>
        </Card>
      </div>
      <MoodCard date={date} />
      <NutritionAnalytics />
    </div>
  );
}

function DayHeader({ date }: { date: ISODate }) {
  const theme = usePlanner((s) => s.dayMeta[date]?.selfCareTheme ?? "");
  const setDayMeta = usePlanner((s) => s.setDayMeta);
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{fmt(date, { weekday: "long", month: "short", day: "numeric" })}</h1>
      {editing ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setDayMeta(date, { selfCareTheme: String(new FormData(e.currentTarget).get("theme")).trim() });
            setEditing(false);
          }}
        >
          <input name="theme" defaultValue={theme} autoFocus placeholder="e.g. Recovery - wash day" className={cn(inputCls, "h-9 w-56")} />
          <button type="submit" className="h-9 rounded-xl bg-inverse px-3 text-xs font-semibold text-on-inverse">
            Save
          </button>
        </form>
      ) : (
        <>
          <span className="text-sm text-ink-soft">{theme || "No theme"}</span>
          <button type="button" onClick={() => setEditing(true)} className="glass-strong rounded-full px-3 py-1 text-xs font-medium">
            Rename day
          </button>
        </>
      )}
    </div>
  );
}

function ThemeWeekStrip({ date }: { date: ISODate }) {
  const setDate = usePlanner((s) => s.setSelectedDate);
  const dayMeta = usePlanner((s) => s.dayMeta);
  const src = useProgressSource();
  const today = todayISO();
  return (
    <div className="space-y-3">
      <DateNav
        label={weekRangeLabel(date)}
        onPrev={() => setDate(addDays(date, -7))}
        onNext={() => setDate(addDays(date, 7))}
        onToday={() => setDate(today)}
        isToday={date === today}
      />
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-7 sm:gap-3">
        {weekDays(date).map((d) => {
          const active = d === date;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDate(d)}
              aria-pressed={active}
              className={cn(
                "flex min-w-[84px] flex-1 flex-col items-center gap-1.5 rounded-[20px] px-1 py-3 transition active:scale-95",
                active ? "bg-inverse text-on-inverse shadow-lg" : "glass hover:bg-glass-strong",
              )}
            >
              <span className={cn("text-xs", active ? "opacity-80" : "text-ink-soft")}>{fmt(d, { weekday: "short" })}</span>
              <ProgressRing value={dayProgress(src, d).selfCare.pct} size={36} stroke={2.5} color={active ? "var(--on-inverse)" : "var(--pink)"}>
                {fmt(d, { day: "numeric" })}
              </ProgressRing>
              <span className={cn("line-clamp-1 text-[10px]", active ? "opacity-70" : "text-ink-faint")}>
                {dayMeta[d]?.selfCareTheme || "-"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SectionCard({ section, date }: { section: SelfCareSection; date: ISODate }) {
  const all = usePlanner((s) => s.selfCareSteps);
  const log = usePlanner((s) => s.selfCareLog[date]);
  const reorder = usePlanner((s) => s.reorderSteps);
  const addStep = usePlanner((s) => s.addStep);
  const updateSection = usePlanner((s) => s.updateSection);
  const deleteSection = usePlanner((s) => s.deleteSection);
  const steps = useMemo(() => all.filter((s) => s.sectionId === section.id), [all, section.id]);
  const done = steps.filter((s) => log?.[s.id] === "done").length;

  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const { t } = useTranslation();
  const [product, setProduct] = useState("");
  const [note, setNote] = useState("");

  return (
    <Card>
      <CardHeader
        title={
          renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = String(new FormData(e.currentTarget).get("name")).trim();
                if (v) updateSection(section.id, { name: v });
                setRenaming(false);
              }}
            >
              <input name="name" defaultValue={section.name} autoFocus onBlur={(e) => e.currentTarget.form?.requestSubmit()} className={cn(inputCls, "h-8")} />
            </form>
          ) : (
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: section.color }} />
              {section.name}
            </span>
          )
        }
        meta={
          <span className="text-base font-semibold text-ink tabular-nums">
            {done}
            <span className="text-ink-faint">/{steps.length}</span>
          </span>
        }
        action={
          <RowMenu
            items={[
              { label: "Rename", onClick: () => setRenaming(true) },
              {
                label: "Delete section",
                danger: true,
                onClick: () => window.confirm(`Delete ${section.name} and its ${steps.length} steps?`) && deleteSection(section.id),
              },
            ]}
          />
        }
      />
      {steps.length > 0 && (
        <div className="-mt-1 mb-3">
          <ProgressBar value={Math.round((done / steps.length) * 100)} color={section.color} hatched />
        </div>
      )}
      <Reorder.Group axis="y" values={steps.map((s) => s.id)} onReorder={(ids) => reorder(section.id, ids)} className="space-y-0.5">
        {steps.map((s) => (
          <StepRow
            key={s.id}
            step={s}
            date={date}
            status={log?.[s.id]}
            onMove={(dir) => {
              const ids = steps.map((x) => x.id);
              const i = ids.indexOf(s.id);
              const j = i + dir;
              if (j < 0 || j >= ids.length) return;
              [ids[i], ids[j]] = [ids[j], ids[i]];
              reorder(section.id, ids);
            }}
          />
        ))}
      </Reorder.Group>
      {steps.length === 0 && <p className="py-2 text-sm text-ink-faint">{t("No steps yet.")}</p>}
      <Collapse open={adding}>
        <form
          className="mt-2 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!product.trim()) return;
            addStep({ sectionId: section.id, product: product.trim(), note: note.trim() || undefined, toBuy: false });
            setProduct("");
            setNote("");
          }}
        >
          <input value={product} onChange={(e) => setProduct(e.target.value)} autoFocus placeholder="Product or step" aria-label="Product" className={inputCls} />
          <div className="flex gap-2">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="How to use (optional)" aria-label="Note" className={inputCls} />
            <button type="submit" className="h-10 shrink-0 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse">
              Add
            </button>
          </div>
        </form>
      </Collapse>
      <button type="button" onClick={() => setAdding((a) => !a)} className="mt-3 w-full text-center text-sm text-ink-soft hover:text-ink">
        {adding ? "Done adding" : t("+ Add step")}
      </button>
    </Card>
  );
}

function StepRow({
  step,
  date,
  status,
  onMove,
}: {
  step: SelfCareStep;
  date: ISODate;
  status?: "done" | "skipped";
  onMove: (dir: -1 | 1) => void;
}) {
  const controls = useDragControls();
  const cycle = usePlanner((s) => s.cycleStep);
  const update = usePlanner((s) => s.updateStep);
  const del = usePlanner((s) => s.deleteStep);
  const toggleToBuy = usePlanner((s) => s.toggleToBuy);
  const [editing, setEditing] = useState(false);

  return (
    <Reorder.Item
      value={step.id}
      dragListener={false}
      dragControls={controls}
      className="group relative flex items-center gap-3 rounded-2xl bg-transparent py-2"
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 28px -8px rgba(0,0,0,0.25)", background: "var(--glass-strong)" }}
    >
      <CheckCircle
        state={status ?? "empty"}
        label={`${step.product}: tap to mark done, again to skip`}
        onClick={() => cycle(date, step.id)}
      />
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            className="space-y-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const product = String(f.get("product")).trim();
              if (product) update(step.id, { product, note: String(f.get("note")).trim() || undefined });
              setEditing(false);
            }}
          >
            <input name="product" defaultValue={step.product} autoFocus className={cn(inputCls, "h-8")} />
            <div className="flex gap-1.5">
              <input name="note" defaultValue={step.note} placeholder="Note" className={cn(inputCls, "h-8")} />
              <button type="submit" className="h-8 rounded-lg bg-inverse px-2.5 text-xs font-semibold text-on-inverse">
                Save
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className="flex items-center gap-1.5 text-sm">
              <Strike on={status === "done"}>
                <span className={cn(status === "skipped" && "text-ink-faint")}>{step.product}</span>
              </Strike>
              {/* Orange when set (also on the Self-care restock grocery list); faint on hover to add */}
              <button
                type="button"
                onClick={() => toggleToBuy(step.id)}
                aria-pressed={step.toBuy}
                title={step.toBuy ? "On your grocery list. Click to remove" : "Add to grocery list"}
                className={cn(
                  "shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold transition",
                  step.toBuy
                    ? "bg-[#f59e0b]/20 text-[#d97706]"
                    : "border border-dashed border-line text-ink-faint opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden",
                )}
              >
                to buy
              </button>
            </p>
            {step.note && <p className="truncate text-xs text-ink-faint">{step.note}</p>}
          </>
        )}
      </div>
      <ReminderBell tab="self-care" itemId={step.id} title={step.product} />
      <RowMenu
        items={[
          { label: "Edit", onClick: () => setEditing(true) },
          { label: step.toBuy ? "Remove from to buy" : "Mark to buy", onClick: () => toggleToBuy(step.id) },
          { label: "Delete", danger: true, onClick: () => del(step.id) },
        ]}
      />
      {/* Up/down to reorder by tap; press and drag the pill to move further */}
      <div
        onPointerDown={(e) => e.target === e.currentTarget && controls.start(e)}
        className="flex shrink-0 touch-none flex-col items-center rounded-full border border-line bg-glass-strong"
      >
        <button type="button" aria-label={`Move ${step.product} up`} onClick={() => onMove(-1)} className="grid h-4 w-7 place-items-center rounded-t-full text-ink-faint hover:text-ink">
          <ChevronUp size={13} />
        </button>
        <button type="button" aria-label={`Move ${step.product} down`} onClick={() => onMove(1)} className="grid h-4 w-7 place-items-center rounded-b-full text-ink-faint hover:text-ink">
          <ChevronDown size={13} />
        </button>
      </div>
    </Reorder.Item>
  );
}

function MoodCard({ date }: { date: ISODate }) {
  const [modal, setModal] = useState<MoodModalState>(closedMood);
  const count = usePlanner((s) => s.moodLogs[date]?.length ?? 0);
  const edit = (log: MoodLog) => setModal({ open: true, level: log.level, editing: log });
  return (
    <Card>
      <CardHeader
        title="Mood"
        meta={`${count} log${count === 1 ? "" : "s"}`}
        action={
          <button
            type="button"
            onClick={() => setModal({ open: true, level: "Good" })}
            className="flex items-center gap-1 rounded-full bg-inverse px-3 py-1.5 text-xs font-semibold text-on-inverse"
          >
            <Plus size={13} /> Log mood
          </button>
        }
      />
      <MoodTimeline date={date} onEdit={edit} />
      <div className="mt-5 border-t border-line pt-4">
        <p className="mb-2 text-xs font-medium text-ink-soft">Last 7 days (daily average)</p>
        <MoodWeek date={date} />
      </div>
      <MoodModal date={date} state={modal} onClose={() => setModal(closedMood)} />
    </Card>
  );
}

function Products() {
  const steps = usePlanner((s) => s.selfCareSteps);
  const sections = usePlanner((s) => s.selfCareSections);
  const toggleToBuy = usePlanner((s) => s.toggleToBuy);
  // One card per product name, even if it appears in several sections
  const products = useMemo(() => {
    const m = new Map<string, SelfCareStep[]>();
    for (const s of steps) {
      const k = s.product.toLowerCase();
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.values()].sort((a, b) => a[0].product.localeCompare(b[0].product));
  }, [steps]);
  const toBuy = products.filter((p) => p.some((s) => s.toBuy)).length;

  return (
    <Card>
      <CardHeader title="Products" meta={`${products.length} products - ${toBuy} to buy`} />
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((group) => {
          const first = group[0];
          const needs = group.some((s) => s.toBuy);
          return (
            <li key={first.id} className="flex items-center gap-3 rounded-2xl bg-track/60 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{first.product}</p>
                <p className="flex flex-wrap gap-x-2 text-xs text-ink-faint">
                  {group.map((s) => {
                    const sec = sections.find((x) => x.id === s.sectionId);
                    return (
                      <span key={s.id} className="flex items-center gap-1">
                        <span className="size-1.5 rounded-full" style={{ background: sec?.color }} />
                        {sec?.name}
                      </span>
                    );
                  })}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={needs}
                onClick={() => group.filter((s) => s.toBuy === needs).forEach((s) => toggleToBuy(s.id))}
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                  needs ? "bg-accent/20 text-accent" : "bg-glass-strong text-ink-soft hover:text-ink",
                )}
              >
                {needs ? "To buy" : "Stocked"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-ink-faint">Products marked to buy are added to the Self-care restock list in Groceries.</p>
    </Card>
  );
}
