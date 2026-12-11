"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, LayoutDashboard, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { usePlanner } from "@/store";
import { fmt, toISO } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Card, CardHeader, IconButton } from "@/components/ui";
import { PageEditor } from "./PageEditor";
import { VisionBoardView } from "./VisionBoard";
import { ReminderPopover, useItemReminder } from "@/features/reminders/Reminders";

const preview = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

export function NotebookView() {
  const pages = usePlanner((s) => s.pages);
  const addPage = usePlanner((s) => s.addPage);
  const deletePage = usePlanner((s) => s.deletePage);
  const updatePage = usePlanner((s) => s.updatePage);
  const [renaming, setRenaming] = useState<string | null>(null);
  const sorted = useMemo(() => [...pages].sort((a, b) => b.updatedAt - a.updatedAt), [pages]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = pages.find((p) => p.id === activeId) ?? sorted[0];
  const [mode, setMode] = useState<"notes" | "board">("notes");

  if (mode === "board") return <VisionBoardView onExit={() => setMode("notes")} />;

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setMode("board")}
        className="glass flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-ink-soft hover:text-ink"
      >
        <LayoutDashboard size={15} /> Vision board
      </button>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[260px_1fr] [&>*]:min-w-0">
      <Card className="md:sticky md:top-24">
        <CardHeader
          title="Pages"
          action={
            <IconButton aria-label="New page" onClick={() => setActiveId(addPage())}>
              <Plus size={16} />
            </IconButton>
          }
        />
        <ul className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 md:max-h-[65vh] md:flex-col md:overflow-y-auto">
          {sorted.map((p) => {
            const isActive = p.id === active?.id;
            const text = preview(p.html);
            return (
              <li key={p.id} className="relative shrink-0">
                {renaming === p.id ? (
                  <input
                    autoFocus
                    defaultValue={p.title}
                    placeholder="Untitled"
                    aria-label="Page title"
                    className="block w-full min-w-44 rounded-2xl border border-accent bg-glass-strong p-3 text-sm font-semibold outline-none"
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => {
                      updatePage(p.id, { title: e.target.value.trim() });
                      setRenaming(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setRenaming(null);
                    }}
                  />
                ) : (
                <button
                  type="button"
                  onClick={() => setActiveId(p.id)}
                  aria-pressed={isActive}
                  className={cn(
                    "block w-full min-w-44 rounded-2xl p-3 pr-9 text-left transition",
                    isActive ? "bg-inverse text-on-inverse" : "bg-track/60 hover:bg-track",
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{p.title || "Untitled"}</span>
                    <span className={cn("shrink-0 text-[11px]", isActive ? "opacity-70" : "text-ink-faint")}>
                      {fmt(toISO(new Date(p.updatedAt)), { month: "short", day: "numeric" })}
                    </span>
                  </span>
                  {(text || p.drawing) && (
                    <span className={cn("mt-0.5 line-clamp-2 text-xs", isActive ? "opacity-70" : "text-ink-soft")}>
                      {text || "Drawing"}
                    </span>
                  )}
                </button>
                )}
                {renaming !== p.id && (
                  <PageMenu
                    pageId={p.id}
                    title={p.title || "Untitled note"}
                    inverted={isActive}
                    onRename={() => setRenaming(p.id)}
                    onDelete={() => window.confirm(`Delete "${p.title || "Untitled"}"? This cannot be undone.`) && deletePage(p.id)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      {active ? (
        <PageEditor key={active.id} pageId={active.id} />
      ) : (
        <Card className="grid min-h-72 place-items-center text-sm text-ink-faint">
          <button type="button" onClick={() => setActiveId(addPage())} className="hover:text-ink">
            Create your first page
          </button>
        </Card>
      )}
      </div>
    </div>
  );
}

// "..." opens on hover (tap on touch) to the right of the button, portalled so the scrolling list never clips it
function PageMenu({ pageId, title, inverted, onRename, onDelete }: { pageId: string; title: string; inverted: boolean; onRename: () => void; onDelete: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [remind, setRemind] = useState(false);
  const rem = useItemReminder(pageId);

  const open = () => {
    window.clearTimeout(timer.current);
    const r = ref.current!.getBoundingClientRect();
    const W = 176;
    // To the right of the button, or to its left when the window is too narrow
    setPos({ left: r.right + 6 + W < window.innerWidth ? r.right + 6 : Math.max(8, r.left - W - 6), top: Math.min(r.top - 4, window.innerHeight - 140) });
  };
  const close = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPos(null), 150);
  };
  useEffect(() => {
    if (!pos) return;
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest?.("[data-page-menu]")) setPos(null);
    };
    document.addEventListener("pointerdown", down);
    window.addEventListener("scroll", () => setPos(null), { once: true, capture: true });
    return () => document.removeEventListener("pointerdown", down);
  }, [pos]);

  const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] hover:bg-track";
  const pick = (fn: () => void) => () => {
    setPos(null);
    fn();
  };

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={`Actions for ${title}`}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onMouseEnter={open}
        onMouseLeave={close}
        onClick={() => (pos ? setPos(null) : open())}
        className={cn(
          "absolute bottom-2 right-1.5 grid size-7 place-items-center rounded-full transition",
          inverted ? "text-on-inverse/70 hover:bg-on-inverse/15" : "text-ink-faint hover:bg-track hover:text-ink",
          rem && !inverted && "text-accent",
        )}
      >
        <MoreHorizontal size={16} />
      </button>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {pos && (
              <motion.div
                data-page-menu
                role="menu"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                transition={{ duration: 0.12 }}
                onMouseEnter={open}
                onMouseLeave={close}
                style={pos}
                // the transparent left padding is a hover bridge from the button into the menu
                className="fixed z-[80] w-44 rounded-2xl border border-line bg-canvas p-1 shadow-[var(--glass-shadow)] before:absolute before:-left-3 before:top-0 before:h-full before:w-3"
              >
                <button type="button" role="menuitem" onClick={pick(() => setRemind(true))} className={item}>
                  {rem ? <BellRing size={14} className="text-accent" /> : <Bell size={14} />} Remind me
                </button>
                <button type="button" role="menuitem" onClick={pick(onRename)} className={item}>
                  <Pencil size={14} /> Rename
                </button>
                <button type="button" role="menuitem" onClick={pick(onDelete)} className={cn(item, "text-danger")}>
                  <Trash2 size={14} /> Delete page
                </button>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
      <ReminderPopover open={remind} anchorRef={ref} onClose={() => setRemind(false)} tab="notebook" itemId={pageId} title={title} />
    </>
  );
}
