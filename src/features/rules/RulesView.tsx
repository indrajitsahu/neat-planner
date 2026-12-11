"use client";

import { useMemo, useState } from "react";
import { Reorder, motion, useDragControls } from "framer-motion";
import { GripVertical, Plus } from "lucide-react";
import { usePlanner } from "@/store";
import type { Rule, RuleCategory } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ReminderBell } from "@/features/reminders/Reminders";
import { Card, CardHeader, Collapse, RowMenu, inputCls } from "@/components/ui";

const CATEGORY_COLORS = ["#d66f8c", "#e0a25e", "#5b8fd6", "#6fa86b", "#8367d1", "#4ba3a0", "#9b968f"];

export function RulesView() {
  const categories = usePlanner((s) => s.ruleCategories);
  const rules = usePlanner((s) => s.rules);
  const addCategory = usePlanner((s) => s.addRuleCategory);
  const [hideInactive, setHideInactive] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const activeCount = rules.filter((r) => r.active).length;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <div className="mr-auto">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Rules</h1>
            <p className="mt-1 text-sm text-ink-soft">
              {activeCount} active of {rules.length} - the way you want to live, in one place.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <Switch on={hideInactive} onChange={() => setHideInactive((v) => !v)} label="Hide paused rules" />
            Hide paused
          </label>
          <button
            type="button"
            onClick={() => setAdding((a) => !a)}
            aria-expanded={adding}
            className="flex h-9 items-center gap-1.5 rounded-full bg-inverse px-3.5 text-[13px] font-semibold text-on-inverse"
          >
            <Plus size={14} /> Category
          </button>
        </div>
        <Collapse open={adding}>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              addCategory({ name: name.trim(), color: CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length] });
              setName("");
              setAdding(false);
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Category name, e.g. Health" className={inputCls} />
            <button type="submit" className="h-10 shrink-0 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse">
              Add
            </button>
          </form>
        </Collapse>
      </Card>

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => (
          <CategoryCard key={c.id} category={c} hideInactive={hideInactive} />
        ))}
      </div>
      {categories.length === 0 && <p className="px-2 text-sm text-ink-faint">Add a category to start writing your rules.</p>}
      <p className="px-2 text-xs text-ink-faint">Toggle a rule to pause it without deleting it. Drag the handle to reorder.</p>
    </div>
  );
}

function CategoryCard({ category, hideInactive }: { category: RuleCategory; hideInactive: boolean }) {
  const all = usePlanner((s) => s.rules);
  const addRule = usePlanner((s) => s.addRule);
  const reorder = usePlanner((s) => s.reorderRules);
  const update = usePlanner((s) => s.updateRuleCategory);
  const del = usePlanner((s) => s.deleteRuleCategory);
  const rules = useMemo(() => all.filter((r) => r.categoryId === category.id), [all, category.id]);
  const visible = hideInactive ? rules.filter((r) => r.active) : rules;

  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [text, setText] = useState("");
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
                if (v) update(category.id, { name: v });
                setRenaming(false);
              }}
            >
              <input name="name" defaultValue={category.name} autoFocus onBlur={(e) => e.currentTarget.form?.requestSubmit()} className={cn(inputCls, "h-8")} />
            </form>
          ) : (
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: category.color }} />
              {category.name}
            </span>
          )
        }
        meta={`${rules.filter((r) => r.active).length}/${rules.length}`}
        action={
          <RowMenu
            items={[
              { label: "Rename", onClick: () => setRenaming(true) },
              {
                label: "Change colour",
                onClick: () =>
                  update(category.id, {
                    color: CATEGORY_COLORS[(CATEGORY_COLORS.indexOf(category.color) + 1) % CATEGORY_COLORS.length],
                  }),
              },
              {
                label: "Delete category",
                danger: true,
                onClick: () => window.confirm(`Delete "${category.name}" and its ${rules.length} rules?`) && del(category.id),
              },
            ]}
          />
        }
      />
      {/* Reordering is only offered on the full list so hidden rules keep their place */}
      {hideInactive ? (
        <ul className="space-y-0.5">
          {visible.map((r) => (
            <RuleRow key={r.id} rule={r} />
          ))}
        </ul>
      ) : (
        <Reorder.Group axis="y" values={rules.map((r) => r.id)} onReorder={(ids) => reorder(category.id, ids)} className="space-y-0.5">
          {rules.map((r) => (
            <DraggableRule key={r.id} rule={r} />
          ))}
        </Reorder.Group>
      )}
      {visible.length === 0 && <p className="py-2 text-sm text-ink-faint">{rules.length ? "All paused." : "No rules yet."}</p>}
      <Collapse open={adding}>
        <form
          className="mt-2 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            addRule({ categoryId: category.id, text: text.trim(), note: note.trim() || undefined });
            setText("");
            setNote("");
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} autoFocus placeholder="The rule" aria-label="Rule" className={inputCls} />
          <div className="flex gap-2">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why / detail (optional)" aria-label="Note" className={inputCls} />
            <button type="submit" className="h-10 shrink-0 rounded-xl bg-inverse px-4 text-sm font-semibold text-on-inverse">
              Add
            </button>
          </div>
        </form>
      </Collapse>
      <button type="button" onClick={() => setAdding((a) => !a)} className="mt-3 w-full text-center text-sm text-ink-soft hover:text-ink">
        {adding ? "Done adding" : "+ Add rule"}
      </button>
    </Card>
  );
}

function DraggableRule({ rule }: { rule: Rule }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={rule.id}
      dragListener={false}
      dragControls={controls}
      className="relative rounded-2xl"
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 28px -8px rgba(0,0,0,0.25)", background: "var(--glass-strong)" }}
    >
      <RuleRow
        rule={rule}
        handle={
          <button
            type="button"
            aria-label={`Drag to reorder ${rule.text}`}
            onPointerDown={(e) => controls.start(e)}
            className="grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-full text-ink-faint hover:bg-track hover:text-ink active:cursor-grabbing"
          >
            <GripVertical size={15} />
          </button>
        }
      />
    </Reorder.Item>
  );
}

function RuleRow({ rule, handle }: { rule: Rule; handle?: React.ReactNode }) {
  const update = usePlanner((s) => s.updateRule);
  const del = usePlanner((s) => s.deleteRule);
  const [editing, setEditing] = useState(false);
  const Wrapper = handle ? "div" : "li";

  return (
    <Wrapper className="flex items-center gap-3 py-2">
      <Switch on={rule.active} onChange={() => update(rule.id, { active: !rule.active })} label={`${rule.active ? "Pause" : "Activate"} ${rule.text}`} />
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            className="space-y-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const text = String(f.get("text")).trim();
              if (text) update(rule.id, { text, note: String(f.get("note")).trim() || undefined });
              setEditing(false);
            }}
          >
            <input name="text" defaultValue={rule.text} autoFocus className={cn(inputCls, "h-8")} />
            <div className="flex gap-1.5">
              <input name="note" defaultValue={rule.note} placeholder="Note" className={cn(inputCls, "h-8")} />
              <button type="submit" className="h-8 rounded-lg bg-inverse px-2.5 text-xs font-semibold text-on-inverse">
                Save
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className={cn("text-sm transition-colors", !rule.active && "text-ink-faint")}>{rule.text}</p>
            {rule.note && <p className="text-xs text-ink-faint">{rule.note}</p>}
          </>
        )}
      </div>
      <ReminderBell tab="rules" itemId={rule.id} title={rule.text} />
      <RowMenu
        items={[
          { label: "Edit", onClick: () => setEditing(true) },
          { label: "Delete", danger: true, onClick: () => del(rule.id) },
        ]}
      />
      {handle}
    </Wrapper>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onChange}
      className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", on ? "bg-sage" : "bg-track")}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 600, damping: 32 }}
        className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow", on ? "right-0.5" : "left-0.5")}
      />
    </button>
  );
}
