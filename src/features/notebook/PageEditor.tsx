"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Eraser,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Minus,
  Pencil,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Type,
  Underline,
  Undo2,
} from "lucide-react";
import { usePlanner } from "@/store";
import { cn } from "@/lib/utils";
import { paletteById } from "@/lib/themes";
import type { PaperTheme } from "@/lib/types";
import { RowMenu } from "@/components/ui";
import { Select } from "@/components/Select";
import { compressImage, NoteImages } from "./NoteImages";
import { sanitizeHtml } from "@/lib/security";
import { uid } from "@/lib/utils";

type Mode = "type" | "pencil" | "marker" | "eraser";
type Pt = { x: number; y: number; p: number };

const PEN_COLORS = ["#1f1d1b", "#c9453e", "#2f6fb3", "#2f8f5f", "#b8742a"];
const PEN_COLORS_DARK = ["#ecebe7", "#ff8a80", "#82b8ff", "#7fdca6", "#f2bd77"];
const PAPER_OPTIONS: { value: PaperTheme; label: string }[] = [
  { value: "light", label: "Light paper" },
  { value: "dark", label: "Dark paper" },
  { value: "auto", label: "Auto" },
];
const MARKER_COLORS = ["#ffd84d", "#8fe0a0", "#ffadc6", "#9fd3ff"];
const TEXT_COLORS = ["#1f1d1b", "#c9453e", "#2f6fb3", "#2f8f5f", "#b8742a", "#7a5cc2"];
const HILITE_COLORS = ["#fff1a8", "#c9f2d2", "#ffd6e3", "#d4ecff", "transparent"];
const TRACKED = ["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList", "justifyCenter", "justifyRight"];
const HISTORY_LIMIT = 30;

// First image file on the clipboard (a copied image, or a screenshot)
const clipboardImage = (data: DataTransfer | null) =>
  [...(data?.files ?? [])].find((f) => f.type.startsWith("image/") && f.type !== "image/svg+xml") ?? null;
const LINE = 32;
const PAD = 24;

export function PageEditor({ pageId }: { pageId: string }) {
  const page = usePlanner((s) => s.pages.find((p) => p.id === pageId));
  const updatePage = usePlanner((s) => s.updatePage);

  const editorRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<Mode>("type");
  const [paperW, setPaperW] = useState(0);
  const [selectedImg, setSelectedImg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Used by the Image button and by pasting an image
  const insertImage = async (file: File) => {
    const paper = paperRef.current;
    if (!paper) return;
    const img = await compressImage(file).catch(() => null);
    if (!img) return;
    const { src, ratio } = img;
    const W = paper.clientWidth;
    const w = Math.min(0.6, 320 / W);
    // Drop it into the visible part of the paper
    const visibleTop = Math.max(0, -paper.getBoundingClientRect().top) + 90;
    const y = Math.min(visibleTop, Math.max(0, paper.clientHeight - w * ratio * W - 20)) / W;
    const id = uid();
    // Read the latest page so two quick pastes do not overwrite each other
    const images = usePlanner.getState().pages.find((p) => p.id === pageId)?.images ?? [];
    updatePage(pageId, { images: [...images, { id, src, x: (1 - w) / 2, y, width: w, height: w * ratio, rotation: 0 }] });
    setMode("type");
    setSelectedImg(id);
  };
  const insertImageRef = useRef(insertImage);
  insertImageRef.current = insertImage;

  // Pasting an image anywhere on the Notebook (not only into the text) adds it to the page
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea")) return;
      const file = clipboardImage(e.clipboardData);
      if (!file) return;
      e.preventDefault();
      insertImageRef.current(file);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  // Drawing tools sit above images, so leave image editing when switching to them
  useEffect(() => {
    if (mode !== "type") setSelectedImg(null);
  }, [mode]);
  const [penIdx, setPenIdx] = useState(0);
  const paperTheme = usePlanner((s) => s.settings.paperTheme);
  const setPaperTheme = usePlanner((s) => s.setPaperTheme);
  const appDark = usePlanner((s) => (paletteById(s.settings.palette).mode ?? s.settings.theme) === "dark");
  // Paper follows its own setting; "auto" follows the app theme. Only the page changes, not the app chrome.
  const darkPaper = paperTheme === "dark" || (paperTheme === "auto" && appDark);
  const pens = darkPaper ? PEN_COLORS_DARK : PEN_COLORS;
  const penColor = pens[penIdx];
  const [markerColor, setMarkerColor] = useState(MARKER_COLORS[0]);
  const [empty, setEmpty] = useState(true);
  const [active, setActive] = useState<string[]>([]);
  const [colorMenu, setColorMenu] = useState<"fore" | "hilite" | null>(null);

  const htmlRef = useRef(page?.html ?? "");
  const saveTimer = useRef<number | undefined>(undefined);
  const drawingRef = useRef(page?.drawing ?? "");
  const history = useRef({ stack: [page?.drawing ?? ""], index: 0 });
  const points = useRef<Pt[] | null>(null);

  // ---------- Text ----------
  const isEmpty = (el: HTMLElement) => !el.textContent?.trim() && !el.querySelector("hr,li");

  useEffect(() => {
    const el = editorRef.current!;
    el.innerHTML = sanitizeHtml(htmlRef.current);
    setEmpty(isEmpty(el));
    return () => {
      // Flush a pending save when switching pages
      if (saveTimer.current !== undefined) {
        window.clearTimeout(saveTimer.current);
        usePlanner.getState().updatePage(pageId, { html: htmlRef.current });
      }
    };
  }, [pageId]);

  const onInput = useCallback(() => {
    const el = editorRef.current!;
    htmlRef.current = el.innerHTML;
    setEmpty(isEmpty(el));
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = undefined;
      updatePage(pageId, { html: htmlRef.current });
    }, 300);
  }, [pageId, updatePage]);

  const refreshActive = useCallback(() => {
    const sel = document.getSelection();
    if (!sel?.anchorNode || !editorRef.current?.contains(sel.anchorNode)) return;
    const block = String(document.queryCommandValue("formatBlock")).toLowerCase();
    setActive([...TRACKED.filter((c) => document.queryCommandState(c)), block]);
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", refreshActive);
    return () => document.removeEventListener("selectionchange", refreshActive);
  }, [refreshActive]);

  const exec = (cmd: string, value?: string) => {
    setMode("type");
    editorRef.current!.focus();
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(cmd, false, value);
    onInput();
    refreshActive();
  };

  // ---------- Drawing ----------
  const paint = (url: string) => {
    const c = mainRef.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!url) return;
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0);
    img.src = url;
  };

  // Canvases track the paper's size (it grows with the text); the drawing is repainted after a resize
  useEffect(() => {
    const paper = paperRef.current!;
    const ro = new ResizeObserver(() => {
      const main = mainRef.current;
      const live = liveRef.current;
      // A last callback can arrive while the editor unmounts
      if (!main || !live) return;
      setPaperW(paper.clientWidth);
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(paper.clientWidth * dpr);
      const h = Math.round(paper.clientHeight * dpr);
      for (const c of [main, live]) {
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
      }
      paint(drawingRef.current);
    });
    ro.observe(paper);
    return () => ro.disconnect();
  }, []);

  const toPoint = (e: PointerEvent | React.PointerEvent): Pt => {
    const c = liveRef.current!;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * c.width) / r.width,
      y: ((e.clientY - r.top) * c.height) / r.height,
      p: e.pressure > 0 ? e.pressure : 0.5,
    };
  };

  const drawLive = () => {
    const pts = points.current!;
    const c = liveRef.current!;
    const ctx = c.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (mode === "marker") {
      ctx.strokeStyle = markerColor;
      ctx.lineWidth = 18 * dpr;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y + (pts.length === 1 ? 0.1 : 0));
      ctx.stroke();
      return;
    }
    // Pencil: per-segment width follows pen pressure
    ctx.strokeStyle = penColor;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[i];
      ctx.lineWidth = (0.9 + b.p * 1.8) * dpr;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y + (i === 0 ? 0.1 : 0));
      ctx.stroke();
    }
  };

  const erase = (a: Pt, b: Pt) => {
    const ctx = mainRef.current!.getContext("2d")!;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineWidth = 26 * (window.devicePixelRatio || 1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y + 0.1);
    ctx.stroke();
    ctx.restore();
  };

  const commitDrawing = (url: string) => {
    drawingRef.current = url;
    const h = history.current;
    h.stack = [...h.stack.slice(0, h.index + 1), url].slice(-HISTORY_LIMIT);
    h.index = h.stack.length - 1;
    updatePage(pageId, { drawing: url });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === "type") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toPoint(e);
    points.current = [pt];
    if (mode === "eraser") erase(pt, pt);
    else drawLive();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!points.current) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const pt = toPoint(ev);
      const prev = points.current[points.current.length - 1];
      points.current.push(pt);
      if (mode === "eraser") erase(prev, pt);
    }
    if (mode !== "eraser") drawLive();
  };

  const onPointerUp = () => {
    if (!points.current) return;
    points.current = null;
    const main = mainRef.current!;
    const live = liveRef.current!;
    if (mode !== "eraser") {
      const ctx = main.getContext("2d")!;
      ctx.save();
      ctx.globalAlpha = mode === "marker" ? 0.45 : 1;
      ctx.drawImage(live, 0, 0);
      ctx.restore();
      live.getContext("2d")!.clearRect(0, 0, live.width, live.height);
    }
    commitDrawing(main.toDataURL("image/png"));
  };

  const stepDrawing = (dir: -1 | 1) => {
    const h = history.current;
    const next = h.index + dir;
    if (next < 0 || next >= h.stack.length) return;
    h.index = next;
    drawingRef.current = h.stack[next];
    paint(h.stack[next]);
    updatePage(pageId, { drawing: h.stack[next] });
  };

  const undo = () => (mode === "type" ? exec("undo") : stepDrawing(-1));
  const redo = () => (mode === "type" ? exec("redo") : stepDrawing(1));

  if (!page) return null;

  const drawing = mode !== "type";
  const isOn = (k: string) => active.includes(k);

  return (
    // Toolbar and paper share one card, split by a divider, so the pad never slides under the toolbar
    <div className="glass min-w-0 rounded-[28px] p-2 sm:p-2.5">
      <div className="relative z-10 space-y-2 border-b border-line px-0.5 pb-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <ModeBtn on={mode === "type"} onClick={() => setMode("type")} icon={<Type size={15} />} label="Type" />
          <ModeBtn on={mode === "pencil"} onClick={() => setMode("pencil")} icon={<Pencil size={15} />} label="Pencil" />
          <ModeBtn on={mode === "marker"} onClick={() => setMode("marker")} icon={<Highlighter size={15} />} label="Marker" />
          <ModeBtn on={mode === "eraser"} onClick={() => setMode("eraser")} icon={<Eraser size={15} />} label="Eraser" />
          <ModeBtn on={false} onClick={() => fileRef.current?.click()} icon={<ImagePlus size={15} />} label="Image" />
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) insertImage(file);
            }}
          />
          {(mode === "pencil" || mode === "marker") && (
            <div className="ml-1 flex items-center gap-1 border-l border-line pl-2">
              {(mode === "pencil" ? pens : MARKER_COLORS).map((c, i) => {
                const selected = (mode === "pencil" ? penColor : markerColor) === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Colour ${c}`}
                    aria-pressed={selected}
                    onClick={() => (mode === "pencil" ? setPenIdx(i) : setMarkerColor(c))}
                    className={cn("size-6 rounded-full border border-black/10 transition", selected && "ring-2 ring-accent ring-offset-1 ring-offset-[var(--glass-strong)]")}
                    style={{ background: c }}
                  />
                );
              })}
            </div>
          )}
          <div className="ml-auto flex items-center gap-0.5">
            <Select
              ariaLabel="Paper theme"
              value={paperTheme}
              onChange={setPaperTheme}
              align="right"
              className="mr-1 h-8 w-auto rounded-full px-3 text-xs font-medium"
              options={PAPER_OPTIONS}
            />
            <ToolBtn label={drawing ? "Undo drawing" : "Undo"} onClick={undo}>
              <Undo2 size={15} />
            </ToolBtn>
            <ToolBtn label={drawing ? "Redo drawing" : "Redo"} onClick={redo}>
              <Redo2 size={15} />
            </ToolBtn>
            <RowMenu
              items={[
                {
                  label: "Clear drawing",
                  danger: true,
                  onClick: () => {
                    paint("");
                    commitDrawing("");
                  },
                },
              ]}
            />
          </div>
        </div>
        <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto border-t border-line pt-2">
          <ToolBtn label="Heading 1" on={isOn("h1")} onClick={() => exec("formatBlock", "<h1>")}>
            <span className="text-xs font-bold">H1</span>
          </ToolBtn>
          <ToolBtn label="Heading 2" on={isOn("h2")} onClick={() => exec("formatBlock", "<h2>")}>
            <span className="text-xs font-bold">H2</span>
          </ToolBtn>
          <ToolBtn label="Body text" onClick={() => exec("formatBlock", "<p>")}>
            <span className="text-xs font-medium">Aa</span>
          </ToolBtn>
          <Divider />
          <ToolBtn label="Bold" on={isOn("bold")} onClick={() => exec("bold")}>
            <Bold size={15} />
          </ToolBtn>
          <ToolBtn label="Italic" on={isOn("italic")} onClick={() => exec("italic")}>
            <Italic size={15} />
          </ToolBtn>
          <ToolBtn label="Underline" on={isOn("underline")} onClick={() => exec("underline")}>
            <Underline size={15} />
          </ToolBtn>
          <ToolBtn label="Strikethrough" on={isOn("strikeThrough")} onClick={() => exec("strikeThrough")}>
            <Strikethrough size={15} />
          </ToolBtn>
          <Divider />
          <ToolBtn label="Bulleted list" on={isOn("insertUnorderedList")} onClick={() => exec("insertUnorderedList")}>
            <List size={15} />
          </ToolBtn>
          <ToolBtn label="Numbered list" on={isOn("insertOrderedList")} onClick={() => exec("insertOrderedList")}>
            <ListOrdered size={15} />
          </ToolBtn>
          <ToolBtn label="Divider line" onClick={() => exec("insertHorizontalRule")}>
            <Minus size={15} />
          </ToolBtn>
          <Divider />
          <ToolBtn label="Align left" onClick={() => exec("justifyLeft")}>
            <AlignLeft size={15} />
          </ToolBtn>
          <ToolBtn label="Align centre" on={isOn("justifyCenter")} onClick={() => exec("justifyCenter")}>
            <AlignCenter size={15} />
          </ToolBtn>
          <ToolBtn label="Align right" on={isOn("justifyRight")} onClick={() => exec("justifyRight")}>
            <AlignRight size={15} />
          </ToolBtn>
          <Divider />
          <div className="relative">
            <ToolBtn label="Text colour" on={colorMenu === "fore"} onClick={() => setColorMenu((m) => (m === "fore" ? null : "fore"))}>
              <Baseline size={15} />
            </ToolBtn>
            <ToolBtn label="Highlight" on={colorMenu === "hilite"} onClick={() => setColorMenu((m) => (m === "hilite" ? null : "hilite"))}>
              <Highlighter size={15} />
            </ToolBtn>
          </div>
          {colorMenu && (
            <div className="flex items-center gap-1 rounded-full bg-track px-1.5 py-1">
              {(colorMenu === "fore" ? TEXT_COLORS : HILITE_COLORS).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c === "transparent" ? "No highlight" : `Colour ${c}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    exec(colorMenu === "fore" ? "foreColor" : "hiliteColor", c);
                    setColorMenu(null);
                  }}
                  className="size-5 shrink-0 rounded-full border border-black/10"
                  style={{
                    background: c === "transparent" ? "linear-gradient(135deg, white 45%, #c9453e 45% 55%, white 55%)" : c,
                  }}
                />
              ))}
            </div>
          )}
          <ToolBtn label="Clear formatting" onClick={() => exec("removeFormat")}>
            <RemoveFormatting size={15} />
          </ToolBtn>
        </div>
      </div>

      <div
        ref={paperRef}
        onPointerDown={() => setSelectedImg(null)}
        className={cn(
          "relative mt-2.5 overflow-hidden rounded-[22px] ring-1 ring-line transition-colors duration-300",
          darkPaper ? "bg-[#23262c] text-[#e9e7e2] [--paper-rule:rgba(255,255,255,0.07)]" : "bg-[#fbfaf7] text-[#1f1d1b] [--paper-rule:rgba(31,29,27,0.09)]",
        )}
      >
        <input
          value={page.title}
          onChange={(e) => updatePage(pageId, { title: e.target.value })}
          placeholder="Untitled"
          aria-label="Page title"
          className="block w-full bg-transparent px-6 pt-7 text-3xl font-semibold tracking-tight outline-none placeholder:text-current placeholder:opacity-30 sm:px-10"
        />
        <div className="relative">
          {empty && (
            <p className="pointer-events-none absolute left-6 opacity-35 sm:left-10" style={{ top: PAD, lineHeight: `${LINE}px` }}>
              Start writing...
            </p>
          )}
          <div
            ref={editorRef}
            contentEditable={mode === "type"}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Page content"
            onInput={onInput}
            onKeyUp={refreshActive}
            onMouseUp={refreshActive}
            // Pasted HTML could carry scripts or tracking markup; keep only plain text
            onPaste={(e) => {
              e.preventDefault();
              const file = clipboardImage(e.clipboardData);
              if (file) insertImage(file);
              else document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
            }}
            onDrop={(e) => e.preventDefault()}
            className={cn(
              "min-h-[62vh] px-6 pb-16 text-[16px] outline-none sm:px-10",
              "[&_h1]:text-[28px] [&_h1]:font-semibold [&_h1]:leading-[64px] [&_h2]:text-xl [&_h2]:font-semibold",
              "[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6",
              "[&_hr]:my-[15px] [&_hr]:border-current [&_hr]:opacity-25",
            )}
            style={{
              paddingTop: PAD,
              lineHeight: `${LINE}px`,
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${LINE - 1}px, var(--paper-rule) ${LINE - 1}px ${LINE}px)`,
              backgroundPosition: `0 ${PAD}px`,
            }}
          />
        </div>
        <NoteImages
          images={page.images ?? []}
          paperRef={paperRef}
          paperW={paperW}
          selectedId={selectedImg}
          onSelect={setSelectedImg}
          onChange={(images) => updatePage(pageId, { images })}
        />
        <canvas ref={mainRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
        <canvas
          ref={liveRef}
          aria-label={drawing ? `${mode} drawing surface` : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={cn("absolute inset-0 size-full touch-none", drawing ? "pointer-events-auto" : "pointer-events-none")}
          style={{
            opacity: mode === "marker" ? 0.45 : 1,
            cursor: mode === "eraser" ? "cell" : drawing ? "crosshair" : undefined,
          }}
        />
      </div>
    </div>
  );
}

function ModeBtn({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition",
        on ? "bg-inverse text-on-inverse" : "text-ink-soft hover:bg-track hover:text-ink",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function ToolBtn({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      // Keep the text selection while clicking toolbar buttons
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-grid size-8 shrink-0 place-items-center rounded-lg transition",
        on ? "bg-inverse text-on-inverse" : "text-ink-soft hover:bg-track hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-5 w-px shrink-0 bg-line" />;
}
