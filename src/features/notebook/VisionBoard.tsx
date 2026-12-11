"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  ChevronDown,
  ChevronLeft,
  Copy,
  Download,
  Image as ImageIcon,
  MousePointer2,
  Paintbrush,
  Palette,
  Pencil,
  Pin,
  Redo2,
  Search,
  Smile,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { toPng } from "html-to-image";
import { motion } from "framer-motion";
import { usePlanner } from "@/store";
import { Popover } from "@/components/Select";
import { TransformBox } from "@/components/TransformBox";
import { compressImage } from "./NoteImages";
import { sanitizeStickerSrc, sanitizeUrl } from "@/lib/security";
import type { BoardItem, BoardItemKind, VisionBoard } from "@/lib/types";
import { cn, uid } from "@/lib/utils";

const RATIO = 0.625; // board height / width

export const BOARD_STYLES: { id: string; name: string; frame: string; canvas: string }[] = [
  { id: "linen", name: "Warm linen", frame: "#e6dccb", canvas: "repeating-linear-gradient(45deg,#f6f0e5 0 6px,#f2eadc 6px 7px)" },
  { id: "pink", name: "Soft pink", frame: "#f3c6cf", canvas: "linear-gradient(160deg,#fff7f8,#fde8ec)" },
  { id: "cork", name: "Corkboard", frame: "#7b5a3c", canvas: "radial-gradient(#b58a5e 1px,transparent 1.5px) 0 0/9px 9px,radial-gradient(#d9b48a 1px,transparent 1.5px) 4px 5px/11px 11px,#c99c6c" },
  { id: "grid", name: "Grid paper", frame: "#d5dae1", canvas: "linear-gradient(#e3e8ee 1px,transparent 1px) 0 0/24px 24px,linear-gradient(90deg,#e3e8ee 1px,transparent 1px) 0 0/24px 24px,#fbfcfd" },
  { id: "sage", name: "Sage", frame: "#c9d8c2", canvas: "linear-gradient(160deg,#f6f9f3,#e7efe2)" },
  { id: "obsidian", name: "Dark obsidian", frame: "#0c0c0f", canvas: "radial-gradient(circle at 30% 20%,#2a2a33,#141418)" },
];
const styleOf = (id: string) => BOARD_STYLES.find((s) => s.id === id) ?? BOARD_STYLES[0];

const PACKS: { name: string; items: string[] }[] = [
  { name: "Flowers", items: ["🌸", "🌷", "🌹", "🌻", "🌼", "💐", "🪷", "🌺", "🪻", "🥀"] },
  { name: "Stars & sparkles", items: ["⭐", "🌟", "✨", "💫", "🌠", "🌙", "☀️", "🌈", "⚡", "🔮"] },
  { name: "Hearts", items: ["❤️", "🩷", "🧡", "💛", "💚", "🩵", "💜", "🤍", "💖", "💝"] },
  { name: "Leaves", items: ["🌿", "🍃", "🌱", "🍀", "🌵", "🌴", "🍂", "🍁", "🪴", "🌾"] },
  { name: "Music", items: ["🎵", "🎶", "🎧", "🎹", "🎸", "🎤", "🎼", "🥁", "🎷", "🎻"] },
  { name: "Minimal", items: ["☕", "📚", "✈️", "🏡", "💪", "🧘", "🏃", "💰", "🎓", "📷"] },
];
const BADGES = ["DREAM BIG", "2027", "GOALS", "You got this", "Self love", "Travel more", "Glow up", "Stay focused", "Gratitude", "Level up"];
const ONLINE_SETS = "noto,twemoji,fluent-emoji-flat,openmoji";

const TEXT_COLORS = ["#1f1d1a", "#ffffff", "#c2410c", "#be185d", "#4f46e5", "#15803d"];
const NOTE_COLORS = ["#fff3a8", "#ffd6e0", "#cdeafe", "#d4f5d2", "#e7dcff", "#ffe0c2"];
const TAPE_COLORS = ["#f9c6d0", "#bfe3f5", "#cfe8c4", "#fde7a6", "#d9cff5", "#f4f1ea"];
const PIN_COLORS = ["#e2453c", "#2f6fdc", "#f2b31b", "#2e9e5b", "#8b5cf6", "#222222"];
const TEXT_BGS = ["none", "#ffffff", "linear-gradient(135deg,#fbc2eb,#a6c1ee)", "linear-gradient(135deg,#fddb92,#d1fdff)", "linear-gradient(135deg,#f6d365,#fda085)", "#1f1d1a"];
const FONTS = {
  sans: "var(--font-sans, ui-sans-serif, system-ui, sans-serif)",
  serif: "Georgia, 'Times New Roman', serif",
  hand: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive",
};

const tapeFill = (it: BoardItem) => {
  const c = it.color ?? TAPE_COLORS[0];
  if (it.variant === "striped") return `repeating-linear-gradient(45deg,${c} 0 8px,#ffffffaa 8px 14px)`;
  return c;
};

function ItemView({ item, W, editing, onText }: { item: BoardItem; W: number; editing: boolean; onText: (t: string) => void }) {
  const h = item.height * W;
  const editor = (className: string, style: React.CSSProperties) => (
    <textarea
      autoFocus
      defaultValue={item.text}
      aria-label="Edit text"
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={(e) => onText(e.target.value)}
      className={cn("size-full resize-none bg-transparent outline-none", className)}
      style={style}
    />
  );
  switch (item.kind) {
    case "photo":
      return (
        <div
          className={cn(
            "size-full overflow-hidden",
            item.frame === "polaroid" && "bg-white p-[5%] pb-[16%] shadow-[0_6px_16px_rgba(0,0,0,0.25)]",
            item.frame === "rounded" && "rounded-[10%] shadow-[0_6px_16px_rgba(0,0,0,0.2)]",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sanitizeUrl(item.src) || undefined} alt="" draggable={false} className="size-full object-cover" />
        </div>
      );
    case "sticker":
      if (item.emoji) return <div className="grid size-full place-items-center leading-none" style={{ fontSize: h * 0.82 }}>{item.emoji}</div>;
      if (item.badge)
        return (
          <div className="grid size-full place-items-center whitespace-nowrap rounded-full bg-[#1f1d1a] px-[8%] font-bold tracking-wide text-white shadow" style={{ fontSize: h * 0.42 }}>
            {item.badge}
          </div>
        );
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={sanitizeStickerSrc(item.src) || undefined} alt="" draggable={false} className="size-full object-contain drop-shadow" />;
    case "text": {
      const style: React.CSSProperties = {
        fontFamily: FONTS[item.font ?? "serif"],
        fontSize: (item.size ?? 0.045) * W,
        color: item.color,
        textAlign: item.align,
        lineHeight: 1.15,
      };
      return (
        <div
          className={cn("size-full overflow-hidden rounded-[6%] p-[3%]", item.background !== "none" && "shadow")}
          style={{ background: item.background === "none" ? undefined : item.background }}
        >
          {editing ? editor("", style) : <div className="size-full whitespace-pre-wrap break-words" style={style}>{item.text}</div>}
        </div>
      );
    }
    case "note": {
      const style: React.CSSProperties = { fontFamily: FONTS.hand, fontSize: W * 0.02, color: "#3b3530", lineHeight: 1.25 };
      return (
        <div className="size-full p-[8%] shadow-[0_8px_18px_rgba(0,0,0,0.22)]" style={{ background: item.color }}>
          {editing ? editor("", style) : <div className="size-full overflow-hidden whitespace-pre-wrap break-words" style={style}>{item.text}</div>}
        </div>
      );
    }
    case "tape":
      return (
        <div
          className="size-full opacity-80 shadow-sm [clip-path:polygon(2%_0,98%_4%,100%_50%,98%_96%,2%_100%,0_50%)]"
          style={{ background: tapeFill(item) }}
        />
      );
    case "pin":
      if (item.variant === "clip")
        return (
          <svg viewBox="0 0 40 56" className="size-full drop-shadow">
            <rect x="4" y="22" width="32" height="30" rx="4" fill={item.color} />
            <path d="M12 24 V8 a8 8 0 0 1 16 0 V24" fill="none" stroke="#9aa0a6" strokeWidth="3" />
          </svg>
        );
      return (
        <div
          className="size-full rounded-full shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
          style={{ background: `radial-gradient(circle at 35% 30%,#ffffffcc 0 12%,${item.color} 32%,${item.color})` }}
        />
      );
  }
}

const DEFAULTS: Record<BoardItemKind, Partial<BoardItem>> = {
  photo: { width: 0.26, frame: "polaroid" },
  sticker: { width: 0.1, height: 0.1 },
  text: { width: 0.34, height: 0.1, text: "Dream big", font: "serif", size: 0.045, color: "#1f1d1a", align: "center", background: "none" },
  note: { width: 0.18, height: 0.18, text: "Write it down...", color: NOTE_COLORS[0], rotation: -3 },
  tape: { width: 0.16, height: 0.035, rotation: -8, variant: "pastel", color: TAPE_COLORS[0] },
  pin: { width: 0.035, height: 0.035, variant: "pin", color: PIN_COLORS[0] },
};

export function VisionBoardView({ onExit }: { onExit: () => void }) {
  const boards = usePlanner((s) => s.visionBoards);
  const addBoard = usePlanner((s) => s.addBoard);
  const [boardId, setBoardId] = useState<string | null>(null);
  const board = boards.find((b) => b.id === boardId) ?? boards[0];

  // A first board is created on first visit
  useEffect(() => {
    if (!boards.length) setBoardId(addBoard("My vision board"));
  }, [boards.length, addBoard]);

  if (!board) return null;
  return <Board key={board.id} board={board} onSwitch={setBoardId} onExit={onExit} />;
}

function ToolButton({ icon, label, onClick, active, disabled, buttonRef }: { icon: ReactNode; label: string; onClick: () => void; active?: boolean; disabled?: boolean; buttonRef?: React.RefObject<HTMLButtonElement | null> }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium transition disabled:opacity-35 sm:px-3",
        active ? "bg-inverse text-on-inverse" : "text-ink-soft hover:bg-track hover:text-ink",
      )}
    >
      {icon}
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}

function Board({ board, onSwitch, onExit }: { board: VisionBoard; onSwitch: (id: string) => void; onExit: () => void }) {
  const update = usePlanner((s) => s.updateBoard);
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [W, setW] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [past, setPast] = useState<BoardItem[][]>([]);
  const [future, setFuture] = useState<BoardItem[][]>([]);
  const [pop, setPop] = useState<"sticker" | "style" | "boards" | "item" | null>(null);
  const [exporting, setExporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const stickerRef = useRef<HTMLButtonElement>(null);
  const styleRef = useRef<HTMLButtonElement>(null);
  const boardsRef = useRef<HTMLButtonElement>(null);
  const itemStyleRef = useRef<HTMLButtonElement>(null);
  const items = board.items;
  const look = styleOf(board.style);
  const sel = items.find((i) => i.id === selected);

  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => canvasRef.current && setW(canvasRef.current.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const commit = (next: BoardItem[]) => {
    setPast((p) => [...p.slice(-49), items]);
    setDragOver(false);
    setFuture([]);
    update(board.id, { items: next });
  };
  const patch = (id: string, p: Partial<BoardItem>) => commit(items.map((i) => (i.id === id ? { ...i, ...p } : i)));
  const topZ = items.reduce((m, i) => Math.max(m, i.z), 0);

  const add = (kind: BoardItemKind, extra: Partial<BoardItem> = {}, at?: { x: number; y: number }) => {
    const d = { ...DEFAULTS[kind], ...extra };
    const width = d.width!;
    const height = d.height ?? width;
    // Spread new items over the middle of the board (or drop at a point) so they do not pile up
    const cx = at?.x ?? 0.2 + Math.random() * 0.6;
    const cy = at?.y ?? RATIO * (0.25 + Math.random() * 0.5);
    const item: BoardItem = {
      rotation: kind === "photo" || kind === "sticker" ? Math.round((Math.random() - 0.5) * 8) : 0,
      ...d,
      id: uid(),
      kind,
      width,
      height,
      x: Math.min(Math.max(cx - width / 2, 0), 1 - width),
      y: Math.min(Math.max(cy - height / 2, 0), RATIO - height),
      z: topZ + 1,
    };
    commit([...items, item]);
    setSelected(item.id);
    setPop(null);
  };

  // Photos come from the picker, drag and drop, or paste. Items are added one by one, so read the latest board each time
  const addPhoto = async (files: FileList | File[] | null, at?: { x: number; y: number }) => {
    for (const f of Array.from(files ?? [])) {
      const img = await compressImage(f).catch(() => null);
      if (!img) continue;
      const { src, ratio } = img;
      // Polaroid padding is 5% sides, 5% top, 16% bottom of the frame width
      addRef.current("photo", { src, height: DEFAULTS.photo.width! * (ratio * 0.9 + 0.21) }, at);
    }
  };
  const addRef = useRef(add);
  addRef.current = add;
  const duplicate = (it: BoardItem) => {
    const copy = { ...it, id: uid(), x: Math.min(it.x + 0.03, 1 - it.width), y: Math.min(it.y + 0.03, RATIO - it.height), z: topZ + 1 };
    commit([...items, copy]);
    setSelected(copy.id);
  };
  const pointAt = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.width };
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input,textarea,[contenteditable]")) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      addPhoto(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  const undo = () => {
    const prev = past.at(-1);
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [items, ...f]);
    update(board.id, { items: prev });
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, items]);
    update(board.id, { items: next });
  };

  const download = async () => {
    setSelected(null);
    setEditing(null);
    setExporting(true);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const url = await toPng(canvasRef.current!, { pixelRatio: 2, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = `${board.title.replace(/[^\w -]+/g, "").trim() || "vision-board"}.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input,textarea,[contenteditable]");
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
        commit(items.filter((i) => i.id !== selected));
        setSelected(null);
      } else if (e.key === "Escape") setSelected(null);
      else if (sel && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 0.02 : 0.004;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        patch(sel.id, { x: sel.x + dx, y: sel.y + dy });
      } else if (sel && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicate(sel);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const roundBtn = "grid size-8 place-items-center rounded-full hover:bg-track";

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="glass flex flex-wrap items-center gap-1 rounded-[22px] p-1.5">
        <button type="button" onClick={onExit} className="flex h-9 items-center gap-1 rounded-full bg-track px-3 text-[13px] font-medium hover:text-ink">
          <ChevronLeft size={15} /> Notes
        </button>
        <button
          ref={boardsRef}
          type="button"
          onClick={() => setPop(pop === "boards" ? null : "boards")}
          className="flex h-9 min-w-0 max-w-44 items-center gap-1 rounded-full px-3 text-[13px] font-semibold hover:bg-track"
        >
          <span className="truncate">{board.title}</span>
          <ChevronDown size={14} className="shrink-0 opacity-60" />
        </button>
        <BoardsMenu open={pop === "boards"} anchorRef={boardsRef} board={board} onSwitch={onSwitch} onClose={() => setPop(null)} />

        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
        <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
          <ToolButton icon={<ImageIcon size={16} />} label="Photo" onClick={() => fileRef.current?.click()} />
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => (addPhoto(e.target.files), (e.target.value = ""))} />
          <ToolButton buttonRef={stickerRef} icon={<Smile size={16} />} label="Sticker" active={pop === "sticker"} onClick={() => setPop(pop === "sticker" ? null : "sticker")} />
          <ToolButton icon={<Type size={16} />} label="Text" onClick={() => add("text")} />
          <ToolButton icon={<StickyNote size={16} />} label="Note" onClick={() => add("note", { color: NOTE_COLORS[items.length % NOTE_COLORS.length] })} />
          <ToolButton icon={<Paintbrush size={16} />} label="Tape" onClick={() => add("tape", { color: TAPE_COLORS[items.length % TAPE_COLORS.length] })} />
          <ToolButton icon={<Pin size={16} />} label="Pin" onClick={() => add("pin")} />
        </div>
        <StickerMenu open={pop === "sticker"} anchorRef={stickerRef} onClose={() => setPop(null)} onPick={(p) => add("sticker", p)} />

        <div className="ml-auto flex items-center gap-0.5">
          <ToolButton icon={<MousePointer2 size={16} />} label="Select" active={!selected} onClick={() => (setSelected(null), setEditing(null))} />
          <ToolButton icon={<Undo2 size={16} />} label="Undo" disabled={!past.length} onClick={undo} />
          <ToolButton icon={<Redo2 size={16} />} label="Redo" disabled={!future.length} onClick={redo} />
          <ToolButton icon={<Download size={16} />} label="Download" disabled={exporting} onClick={download} />
          <ToolButton buttonRef={styleRef} icon={<Palette size={16} />} label="Board style" active={pop === "style"} onClick={() => setPop(pop === "style" ? null : "style")} />
        </div>
        <Popover open={pop === "style"} anchorRef={styleRef} onClose={() => setPop(null)} align="right" className="w-60">
          {BOARD_STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => (update(board.id, { style: s.id }), setPop(null))}
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-track"
            >
              <span className="size-8 shrink-0 rounded-lg border-[3px]" style={{ background: s.canvas, borderColor: s.frame }} />
              <span className="flex-1">{s.name}</span>
              {s.id === board.style && <Check size={14} />}
            </button>
          ))}
        </Popover>
      </div>

      {/* Board */}
      <div className="rounded-[22px] p-[1.6%] shadow-[var(--glass-shadow)]" style={{ background: look.frame }}>
        <div
          ref={canvasRef}
          className="relative w-full overflow-hidden rounded-[14px]"
          style={{ aspectRatio: `1 / ${RATIO}`, background: look.canvas }}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={(e) => e.target === e.currentTarget && setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addPhoto(e.dataTransfer.files, pointAt(e));
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              setSelected(null);
              setEditing(null);
            }
          }}
        >
          {dragOver && (
            <div className="pointer-events-none absolute inset-3 z-[1000] grid place-items-center rounded-xl border-2 border-dashed border-accent bg-accent/10 text-sm font-semibold text-accent">
              Drop photos to pin them here
            </div>
          )}
          {items.length === 0 && !exporting && (
            <p className={cn("pointer-events-none absolute inset-0 grid place-items-center px-6 text-center text-sm", board.style === "obsidian" ? "text-white/50" : "text-black/40")}>
              Add photos, stickers, words and notes from the toolbar, or drop and paste photos here. Drag to move, use the corner handles to resize and the top handle to rotate. Double-click text to edit.
            </p>
          )}
          {W > 0 &&
            [...items]
              .sort((a, b) => a.z - b.z)
              .map((it) => (
                <TransformBox
                  key={it.id}
                  value={it}
                  containerRef={canvasRef}
                  W={W}
                  label={it.kind}
                  zIndex={it.z}
                  selected={it.id === selected}
                  onSelect={() => {
                    setSelected(it.id);
                    if (editing !== it.id) setEditing(null);
                  }}
                  onCommit={(f) => patch(it.id, f)}
                  actions={
                    <>
                      {(it.kind === "text" || it.kind === "note") && (
                        <button type="button" aria-label="Edit text" title="Edit text" onClick={() => setEditing(editing === it.id ? null : it.id)} className={roundBtn}>
                          <Pencil size={14} />
                        </button>
                      )}
                      {it.kind !== "sticker" && (
                        <button
                          ref={it.id === selected ? itemStyleRef : undefined}
                          type="button"
                          aria-label="Style"
                          title="Style"
                          onClick={() => setPop(pop === "item" ? null : "item")}
                          className={roundBtn}
                        >
                          <Palette size={14} />
                        </button>
                      )}
                      <button type="button" aria-label="Duplicate" title="Duplicate (Ctrl+D)" onClick={() => duplicate(it)} className={roundBtn}>
                        <Copy size={14} />
                      </button>
                      <button type="button" aria-label="Bring to front" title="Bring to front" onClick={() => patch(it.id, { z: topZ + 1 })} className={roundBtn}>
                        <ArrowUpToLine size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Send to back"
                        title="Send to back"
                        onClick={() => patch(it.id, { z: items.reduce((m, i) => Math.min(m, i.z), 0) - 1 })}
                        className={roundBtn}
                      >
                        <ArrowDownToLine size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete"
                        title="Delete"
                        onClick={() => (commit(items.filter((i) => i.id !== it.id)), setSelected(null))}
                        className={cn(roundBtn, "text-danger hover:bg-danger/10")}
                      >
                        <Trash2 size={14} />
                      </button>
                      <button type="button" aria-label="Done" onClick={() => (setSelected(null), setEditing(null))} className="grid size-8 place-items-center rounded-full bg-inverse text-on-inverse">
                        <Check size={14} />
                      </button>
                    </>
                  }
                >
                  <motion.div
                    className={cn("size-full transition-[filter] duration-150", it.id !== selected && "hover:drop-shadow-[0_0_0.5px_var(--accent)] hover:brightness-[1.03]")}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 22 }}
                    onDoubleClick={() => (it.kind === "text" || it.kind === "note") && (setSelected(it.id), setEditing(it.id))}
                  >
                    <ItemView
                      item={it}
                      W={W}
                      editing={editing === it.id}
                      onText={(text) => {
                        setEditing(null);
                        if (text !== it.text) patch(it.id, { text });
                      }}
                    />
                  </motion.div>
                </TransformBox>
              ))}
        </div>
      </div>
      {sel && <ItemStyle item={sel} open={pop === "item"} anchorRef={itemStyleRef} onClose={() => setPop(null)} onPatch={(p) => patch(sel.id, p)} />}
    </div>
  );
}

function BoardsMenu({ open, anchorRef, board, onSwitch, onClose }: { open: boolean; anchorRef: React.RefObject<HTMLButtonElement | null>; board: VisionBoard; onSwitch: (id: string) => void; onClose: () => void }) {
  const boards = usePlanner((s) => s.visionBoards);
  const addBoard = usePlanner((s) => s.addBoard);
  const update = usePlanner((s) => s.updateBoard);
  const del = usePlanner((s) => s.deleteBoard);
  const item = "flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left hover:bg-track";
  return (
    <Popover open={open} anchorRef={anchorRef} onClose={onClose} className="w-60">
      {boards.map((b) => (
        <button key={b.id} type="button" onClick={() => (onSwitch(b.id), onClose())} className={item}>
          <span className="min-w-0 flex-1 truncate">{b.title}</span>
          {b.id === board.id && <Check size={14} />}
        </button>
      ))}
      <div className="my-1 border-t border-line" />
      <button
        type="button"
        className={item}
        onClick={() => {
          const title = window.prompt("Name your new board", `Board ${boards.length + 1}`);
          if (title?.trim()) onSwitch(addBoard(title.trim()));
          onClose();
        }}
      >
        + New board
      </button>
      <button
        type="button"
        className={item}
        onClick={() => {
          const title = window.prompt("Rename board", board.title);
          if (title?.trim()) update(board.id, { title: title.trim() });
          onClose();
        }}
      >
        Rename
      </button>
      <button
        type="button"
        className={cn(item, "text-danger")}
        onClick={() => {
          if (window.confirm(`Delete "${board.title}" and everything on it?`)) {
            del(board.id);
            onSwitch(boards.find((b) => b.id !== board.id)?.id ?? "");
          }
          onClose();
        }}
      >
        Delete board
      </button>
    </Popover>
  );
}

function svgToDataUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function StickerMenu({ open, anchorRef, onClose, onPick }: { open: boolean; anchorRef: React.RefObject<HTMLButtonElement | null>; onClose: () => void; onPick: (p: Partial<BoardItem>) => void }) {
  const [tab, setTab] = useState<"packs" | "search">("packs");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [status, setStatus] = useState("");

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setStatus("Searching...");
    try {
      const r = await fetch(`https://api.iconify.design/search?query=${encodeURIComponent(q.trim())}&limit=48&prefixes=${ONLINE_SETS}`);
      const data = (await r.json()) as { icons?: string[] };
      setResults(data.icons ?? []);
      setStatus(data.icons?.length ? "" : "No stickers found. Try another word.");
    } catch {
      setStatus("Could not reach the sticker library. Check your connection.");
    }
  };

  // Stored inline so the board works offline and exports cleanly to PNG
  const pickOnline = async (icon: string) => {
    const [prefix, name] = icon.split(":");
    const svg = await (await fetch(`https://api.iconify.design/${prefix}/${name}.svg`)).text();
    onPick({ src: svgToDataUrl(svg), width: 0.12, height: 0.12 });
  };

  return (
    <Popover open={open} anchorRef={anchorRef} onClose={onClose} className="max-h-[26rem] w-[min(22rem,calc(100vw-1.5rem))]">
      <div className="mb-1 flex gap-1 p-1">
        {(["packs", "search"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn("flex-1 rounded-full py-1.5 text-xs font-semibold", tab === t ? "bg-inverse text-on-inverse" : "bg-track text-ink-soft")}
          >
            {t === "packs" ? "Sticker packs" : "Search online"}
          </button>
        ))}
      </div>
      {tab === "packs" ? (
        <div className="space-y-2 p-1">
          {PACKS.map((p) => (
            <div key={p.name}>
              <p className="mb-1 px-1 text-[11px] font-medium text-ink-faint">{p.name}</p>
              <div className="grid grid-cols-5 gap-1">
                {p.items.map((e) => (
                  <button key={e} type="button" onClick={() => onPick({ emoji: e })} className="grid h-10 place-items-center rounded-xl text-2xl hover:bg-track">
                    {e}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div>
            <p className="mb-1 px-1 text-[11px] font-medium text-ink-faint">Badges</p>
            <div className="flex flex-wrap gap-1">
              {BADGES.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => onPick({ badge: b, width: Math.min(0.3, 0.05 + b.length * 0.014), height: 0.05 })}
                  className="rounded-full bg-[#1f1d1a] px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-1">
          <form onSubmit={search} className="flex gap-1.5">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoFocus
              placeholder="flower, coffee, plane..."
              aria-label="Search stickers"
              className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-glass-strong px-3 text-sm outline-none focus:border-accent"
            />
            <button type="submit" aria-label="Search" className="grid size-9 place-items-center rounded-xl bg-inverse text-on-inverse">
              <Search size={15} />
            </button>
          </form>
          {status && <p className="px-1 pt-2 text-xs text-ink-faint">{status}</p>}
          <div className="mt-2 grid grid-cols-6 gap-1">
            {results.map((icon) => (
              <button key={icon} type="button" title={icon} onClick={() => pickOnline(icon)} className="grid h-11 place-items-center rounded-xl hover:bg-track">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://api.iconify.design/${icon.replace(":", "/")}.svg`} alt={icon} loading="lazy" className="size-8" />
              </button>
            ))}
          </div>
          <p className="px-1 pt-2 text-[10px] text-ink-faint">Free open-source emoji sets via Iconify.</p>
        </div>
      )}
    </Popover>
  );
}

function Swatches({ colors, value, onPick }: { colors: string[]; value?: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Colour ${c}`}
          onClick={() => onPick(c)}
          className={cn("size-7 rounded-full border border-line", value === c && "ring-2 ring-accent ring-offset-2 ring-offset-[var(--canvas)]")}
          style={{ background: c === "none" ? "repeating-linear-gradient(45deg,#ddd 0 3px,#fff 3px 6px)" : c }}
        />
      ))}
    </div>
  );
}

function Seg<T extends string>({ options, value, onPick }: { options: { value: T; label: string }[]; value?: T; onPick: (v: T) => void }) {
  return (
    <div className="flex gap-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onPick(o.value)}
          className={cn("flex-1 rounded-lg px-2 py-1.5 text-xs font-medium", value === o.value ? "bg-inverse text-on-inverse" : "bg-track text-ink-soft")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ItemStyle({ item, open, anchorRef, onClose, onPatch }: { item: BoardItem; open: boolean; anchorRef: React.RefObject<HTMLButtonElement | null>; onClose: () => void; onPatch: (p: Partial<BoardItem>) => void }) {
  const label = (t: string) => <p className="mb-1 mt-2 text-[11px] font-medium text-ink-faint first:mt-0">{t}</p>;
  return (
    <Popover open={open} anchorRef={anchorRef} onClose={onClose} className="w-64 p-3">
      {item.kind === "text" && (
        <>
          {label("Font")}
          <Seg options={[{ value: "sans", label: "Sans" }, { value: "serif", label: "Serif" }, { value: "hand", label: "Hand" }]} value={item.font} onPick={(font) => onPatch({ font })} />
          {label("Size")}
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0.02}
              max={0.12}
              step={0.005}
              value={item.size ?? 0.045}
              aria-label="Text size"
              onChange={(e) => onPatch({ size: Number(e.target.value) })}
              className="flex-1 accent-[var(--accent)]"
            />
          </div>
          {label("Align")}
          <Seg options={[{ value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" }]} value={item.align} onPick={(align) => onPatch({ align })} />
          {label("Colour")}
          <Swatches colors={TEXT_COLORS} value={item.color} onPick={(color) => onPatch({ color })} />
          {label("Card")}
          <Swatches colors={TEXT_BGS} value={item.background} onPick={(background) => onPatch({ background })} />
        </>
      )}
      {item.kind === "note" && (
        <>
          {label("Colour")}
          <Swatches colors={NOTE_COLORS} value={item.color} onPick={(color) => onPatch({ color })} />
          {label("Tilt")}
          <Seg
            options={[{ value: "-4", label: "Left" }, { value: "0", label: "Straight" }, { value: "4", label: "Right" }]}
            value={String(item.rotation) as "-4" | "0" | "4"}
            onPick={(r) => onPatch({ rotation: Number(r) })}
          />
        </>
      )}
      {item.kind === "tape" && (
        <>
          {label("Style")}
          <Seg options={[{ value: "solid", label: "Solid" }, { value: "pastel", label: "Pastel" }, { value: "striped", label: "Striped" }]} value={item.variant} onPick={(variant) => onPatch({ variant })} />
          {label("Colour")}
          <Swatches colors={TAPE_COLORS} value={item.color} onPick={(color) => onPatch({ color })} />
        </>
      )}
      {item.kind === "pin" && (
        <>
          {label("Type")}
          <Seg
            options={[{ value: "pin", label: "Push pin" }, { value: "clip", label: "Binder clip" }]}
            value={item.variant}
            onPick={(variant) => onPatch(variant === "clip" ? { variant, width: 0.045, height: 0.063 } : { variant, width: 0.035, height: 0.035 })}
          />
          {label("Colour")}
          <Swatches colors={PIN_COLORS} value={item.color} onPick={(color) => onPatch({ color })} />
        </>
      )}
      {item.kind === "photo" && (
        <>
          {label("Frame")}
          <Seg
            options={[{ value: "polaroid", label: "Polaroid" }, { value: "rounded", label: "Rounded" }, { value: "none", label: "None" }]}
            value={item.frame}
            onPick={(frame) => onPatch({ frame })}
          />
        </>
      )}
    </Popover>
  );
}
