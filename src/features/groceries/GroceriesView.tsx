"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { usePlanner } from "@/store";
import { addDays, fmt, startOfWeek, todayISO, weekDays, weekRangeLabel } from "@/lib/date";
import type { GroceryItem, ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ReminderBell } from "@/features/reminders/Reminders";
import {
  Card,
  CardHeader,
  CheckCircle,
  DateNav,
  Field,
  IconButton,
  Modal,
  PrimaryButton,
  RowMenu,
  Strike,
  inputCls,
} from "@/components/ui";

export function GroceriesView() {
  const lists = usePlanner((s) => s.groceryLists);
  const items = usePlanner((s) => s.groceryItems);
  const sorted = useMemo(() => [...lists].sort((a, b) => b.date.localeCompare(a.date)), [lists]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const active = sorted.find((l) => l.id === activeId) ?? sorted[0];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[280px_1fr] [&>*]:min-w-0">
        <Card>
          <CardHeader
            title="Lists"
            action={
              <IconButton aria-label="New list" onClick={() => setNewOpen(true)}>
                <Plus size={16} />
              </IconButton>
            }
          />
          <ul className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 md:flex-col md:overflow-visible">
            {sorted.map((l) => {
              const its = items.filter((i) => i.listId === l.id);
              const isActive = l.id === active?.id;
              return (
                <li key={l.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveId(l.id)}
                    aria-pressed={isActive}
                    className={cn(
                      "flex w-full min-w-48 items-start justify-between gap-3 rounded-2xl p-3 text-left transition",
                      isActive ? "bg-inverse text-on-inverse" : "bg-track/60 hover:bg-track",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{fmt(l.date, { weekday: "short", month: "short", day: "numeric" })}</span>
                      <span className={cn("block truncate text-xs", isActive ? "opacity-70" : "text-ink-soft")}>{l.title}</span>
                    </span>
                    <span className={cn("text-xs tabular-nums", isActive ? "opacity-70" : "text-ink-faint")}>
                      {its.filter((i) => i.got).length}/{its.length}
                    </span>
                  </button>
                </li>
              );
            })}
            {sorted.length === 0 && <li className="text-sm text-ink-faint">No lists yet.</li>}
          </ul>
        </Card>
        {active ? <ListDetail key={active.id} listId={active.id} onDeleted={() => setActiveId(null)} /> : <Card className="text-sm text-ink-faint">Create a list to start.</Card>}
      </div>

      <MealsCard />
      <p className="px-2 text-xs text-ink-faint">Tap a circle to tick. The dots button edits, moves, copies or deletes anything.</p>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New list">
        <NewListForm
          onDone={(id) => {
            setActiveId(id);
            setNewOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}

function NewListForm({ onDone }: { onDone: (id: string) => void }) {
  const add = usePlanner((s) => s.addGroceryList);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onDone(add({ title: title.trim() || "Grocery trip", date, note: note.trim() || undefined }));
      }}
    >
      <Field label="Name">
        <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="Grocery trip" className={inputCls} />
      </Field>
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={inputCls} />
      </Field>
      <Field label="Note">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" className={inputCls} />
      </Field>
      <PrimaryButton type="submit">Create list</PrimaryButton>
    </form>
  );
}

function ListDetail({ listId, onDeleted }: { listId: string; onDeleted: () => void }) {
  const list = usePlanner((s) => s.groceryLists.find((l) => l.id === listId));
  const allLists = usePlanner((s) => s.groceryLists);
  const allItems = usePlanner((s) => s.groceryItems);
  const addItem = usePlanner((s) => s.addGroceryItem);
  const updateList = usePlanner((s) => s.updateGroceryList);
  const deleteList = usePlanner((s) => s.deleteGroceryList);
  const items = allItems.filter((i) => i.listId === listId);
  const toGet = items.filter((i) => !i.got);
  const got = items.filter((i) => i.got);

  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [renaming, setRenaming] = useState(false);
  if (!list) return null;

  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold">{fmt(list.date, { weekday: "short", month: "short", day: "numeric" })}</h2>
          {renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = String(new FormData(e.currentTarget).get("title")).trim();
                if (v) updateList(list.id, { title: v });
                setRenaming(false);
              }}
            >
              <input name="title" defaultValue={list.title} autoFocus onBlur={(e) => e.currentTarget.form?.requestSubmit()} className={cn(inputCls, "mt-1 h-8")} />
            </form>
          ) : (
            <p className="text-sm text-ink-soft">
              {list.title}
              {list.note && <span className="text-ink-faint"> - {list.note}</span>}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-ink-soft tabular-nums">
            {got.length}/{items.length} got
          </span>
          <RowMenu
            items={[
              { label: "Rename", onClick: () => setRenaming(true) },
              { label: "Clear got items", onClick: () => got.forEach((i) => usePlanner.getState().deleteGroceryItem(i.id)) },
              {
                label: "Delete list",
                danger: true,
                onClick: () => {
                  if (window.confirm(`Delete "${list.title}" and its ${items.length} items?`)) {
                    deleteList(list.id);
                    onDeleted();
                  }
                },
              },
            ]}
          />
        </div>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          addItem({ listId, name: name.trim(), qty: qty.trim() || undefined });
          setName("");
          setQty("");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add item" aria-label="Item" className={inputCls} />
        <input value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" aria-label="Quantity" className={cn(inputCls, "w-24")} />
        <button type="submit" className="h-10 shrink-0 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse">
          Add
        </button>
      </form>

      <ul className="mt-3">
        <AnimatePresence initial={false}>
          {[...toGet, ...got].map((i) => (
            <ItemRow key={i.id} item={i} otherLists={allLists.filter((l) => l.id !== listId)} />
          ))}
        </AnimatePresence>
      </ul>
      {items.length === 0 && <p className="mt-3 text-sm text-ink-faint">This list is empty.</p>}
    </Card>
  );
}

function ItemRow({ item, otherLists }: { item: GroceryItem; otherLists: { id: string; title: string }[] }) {
  const toggle = usePlanner((s) => s.toggleGroceryItem);
  const update = usePlanner((s) => s.updateGroceryItem);
  const add = usePlanner((s) => s.addGroceryItem);
  const del = usePlanner((s) => s.deleteGroceryItem);
  const [editing, setEditing] = useState(false);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0"
    >
      <CheckCircle state={item.got ? "done" : "empty"} label={`Got ${item.name}`} onClick={() => toggle(item.id)} />
      {editing ? (
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const name = String(f.get("name")).trim();
            if (name) update(item.id, { name, qty: String(f.get("qty")).trim() || undefined });
            setEditing(false);
          }}
        >
          <input name="name" defaultValue={item.name} autoFocus className={cn(inputCls, "h-8")} />
          <input name="qty" defaultValue={item.qty} placeholder="Qty" className={cn(inputCls, "h-8 w-20")} />
          <button type="submit" className="h-8 rounded-lg bg-inverse px-2.5 text-xs font-semibold text-on-inverse">
            Save
          </button>
        </form>
      ) : (
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <Strike on={item.got}>{item.name}</Strike>
          </p>
          {item.qty && <p className="text-xs text-ink-faint">{item.qty}</p>}
        </div>
      )}
      <ReminderBell tab="groceries" itemId={item.id} title={`Buy ${item.name}`} />
      <RowMenu
        items={[
          { label: "Edit", onClick: () => setEditing(true) },
          ...otherLists.flatMap((l) => [
            { label: `Move to ${l.title}`, onClick: () => update(item.id, { listId: l.id }) },
            { label: `Copy to ${l.title}`, onClick: () => add({ listId: l.id, name: item.name, qty: item.qty }) },
          ]),
          { label: "Delete", danger: true, onClick: () => del(item.id) },
        ]}
      />
    </motion.li>
  );
}

const DEFAULT_SLOTS = ["Lunch", "Dinner"];

function MealsCard() {
  const selected = usePlanner((s) => s.selectedDate);
  const meals = usePlanner((s) => s.meals);
  const copyLastWeek = usePlanner((s) => s.copyMealsFromPreviousWeek);
  const [week, setWeek] = useState(startOfWeek(selected));
  const today = todayISO();
  const days = weekDays(week);
  const prevWeekHasMeals = meals.some((m) => m.date >= addDays(week, -7) && m.date < week);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Meals this week</h2>
        <button
          type="button"
          disabled={!prevWeekHasMeals}
          onClick={() => copyLastWeek(week)}
          title={prevWeekHasMeals ? "Copy last week's meals into this week" : "Nothing planned last week"}
          className="glass-strong rounded-full px-3 py-1.5 text-xs font-medium disabled:opacity-40"
        >
          Copy last week
        </button>
      </div>
      <div className="mb-4">
        <DateNav
          label={weekRangeLabel(week)}
          onPrev={() => setWeek(addDays(week, -7))}
          onNext={() => setWeek(addDays(week, 7))}
          onToday={() => setWeek(startOfWeek(today))}
          todayLabel="This week"
          isToday={week === startOfWeek(today)}
        />
      </div>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:grid lg:grid-cols-7">
        {days.map((d) => (
          <DayMeals key={d} date={d} isToday={d === today} meals={meals.filter((m) => m.date === d)} />
        ))}
      </div>
    </Card>
  );
}

function DayMeals({ date, isToday, meals }: { date: ISODate; isToday: boolean; meals: { slot: string; text: string }[] }) {
  const [adding, setAdding] = useState(false);
  const slots = [...DEFAULT_SLOTS, ...meals.map((m) => m.slot).filter((s) => !DEFAULT_SLOTS.includes(s))];
  return (
    <div className={cn("flex min-w-40 flex-1 flex-col gap-2 rounded-2xl bg-track/50 p-2.5", isToday && "ring-2 ring-ink/20")}>
      <div className="flex items-baseline justify-between px-1">
        <span className="text-sm font-semibold">{fmt(date, { weekday: "short" })}</span>
        <span className="text-xs text-ink-faint">{fmt(date, { day: "numeric" })}</span>
      </div>
      {slots.map((slot) => (
        <MealSlot key={slot} date={date} slot={slot} text={meals.find((m) => m.slot === slot)?.text ?? ""} />
      ))}
      {adding ? (
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const slot = String(f.get("slot")).trim();
            const text = String(f.get("text")).trim();
            if (slot && text) usePlanner.getState().setMeal(date, slot, text);
            setAdding(false);
          }}
        >
          <input name="slot" autoFocus placeholder="Meal, e.g. Snack" className={cn(inputCls, "h-8 text-xs")} />
          <input name="text" placeholder="What" className={cn(inputCls, "h-8 text-xs")} />
          <button type="submit" className="h-7 w-full rounded-lg bg-inverse text-xs font-semibold text-on-inverse">
            Add
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="mt-auto py-1 text-xs text-ink-soft hover:text-ink">
          + Meal
        </button>
      )}
    </div>
  );
}

function MealSlot({ date, slot, text }: { date: ISODate; slot: string; text: string }) {
  const setMeal = usePlanner((s) => s.setMeal);
  const [editing, setEditing] = useState(false);
  return (
    <div
      className={cn("rounded-xl rounded-l-md p-2.5 tint-pill", !text && "opacity-70")}
      style={{ ["--tint" as string]: { Breakfast: "var(--sky)", Lunch: "var(--sage)", Dinner: "var(--accent)" }[slot] ?? "var(--pink)" }}
    >
      <p className="text-[10px] font-medium uppercase tracking-wide text-ink-faint">{slot}</p>
      {editing ? (
        <textarea
          defaultValue={text}
          autoFocus
          rows={2}
          aria-label={`${slot} on ${date}`}
          onBlur={(e) => {
            setMeal(date, slot, e.target.value);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.key === "Escape") setEditing(false);
          }}
          className="mt-1 w-full resize-none rounded-lg border border-accent bg-transparent p-1 text-xs outline-none ring-[3px] ring-accent/20"
        />
      ) : (
        <button type="button" onClick={() => setEditing(true)} className={cn("mt-0.5 block w-full text-left text-[13px] leading-snug", !text && "text-ink-faint")}>
          {text || "Tap to plan"}
        </button>
      )}
    </div>
  );
}
