"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

const MIN_SIDE = 24;

// Stored as fractions of the container width; the box works in pixels
export type Frame = { x: number; y: number; width: number; height: number; rotation: number };
type Box = { x: number; y: number; w: number; h: number; r: number };
const toBox = (f: Frame, W: number): Box => ({ x: f.x * W, y: f.y * W, w: f.width * W, h: f.height * W, r: f.rotation });
const HANDLES = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
] as const;

// Move, resize (corners keep the aspect ratio) and rotate any absolutely positioned item
export function TransformBox({
  value,
  containerRef,
  W,
  selected,
  onSelect,
  onCommit,
  actions,
  children,
  label = "item",
  zIndex,
}: {
  value: Frame;
  containerRef: RefObject<HTMLDivElement | null>;
  W: number;
  selected: boolean;
  onSelect: () => void;
  onCommit: (f: Frame) => void;
  actions: ReactNode;
  children: ReactNode;
  label?: string;
  zIndex?: number;
}) {
  const [box, setBox] = useState(() => toBox(value, W));
  const boxRef = useRef(box);
  const dragging = useRef(false);

  // Follow the store (undo, sync, other tabs) and paper resizes, except mid-gesture
  useEffect(() => {
    if (!dragging.current) {
      const b = toBox(value, W);
      boxRef.current = b;
      setBox(b);
    }
  }, [value, W]);

  const update = (b: Box) => {
    boxRef.current = b;
    setBox(b);
  };

  const start = (e: React.PointerEvent, onMove: (ev: PointerEvent, b0: Box, rect: DOMRect) => Box) => {
    e.stopPropagation();
    e.preventDefault();
    if (!selected) onSelect();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const b0 = boxRef.current;
    const rect = containerRef.current!.getBoundingClientRect();
    dragging.current = true;
    const move = (ev: PointerEvent) => update(onMove(ev, b0, rect));
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      dragging.current = false;
      const b = boxRef.current;
      if (b.x !== b0.x || b.y !== b0.y || b.w !== b0.w || b.h !== b0.h || b.r !== b0.r)
        onCommit({ x: b.x / W, y: b.y / W, width: b.w / W, height: b.h / W, rotation: b.r });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };

  const onMoveStart = (e: React.PointerEvent) => {
    const { clientX: x0, clientY: y0 } = e;
    start(e, (ev, b0, rect) => {
      // Keep the centre on the paper so an image can never be lost off the edge
      const cx = Math.min(Math.max(b0.x + b0.w / 2 + ev.clientX - x0, 0), rect.width);
      const cy = Math.min(Math.max(b0.y + b0.h / 2 + ev.clientY - y0, 0), rect.height);
      return { ...b0, x: cx - b0.w / 2, y: cy - b0.h / 2 };
    });
  };

  const onResizeStart = (e: React.PointerEvent, sx: number, sy: number) => {
    const { clientX: x0, clientY: y0 } = e;
    start(e, (ev, b0) => {
      const rad = (b0.r * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const dx = ev.clientX - x0;
      const dy = ev.clientY - y0;
      // Pointer movement in the image's own (rotated) frame
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      let w = b0.w;
      let h = b0.h;
      if (sx && sy) {
        // Corners keep the aspect ratio
        const s = Math.max((b0.w + sx * lx) / b0.w, (b0.h + sy * ly) / b0.h, MIN_SIDE / b0.w, MIN_SIDE / b0.h);
        w = b0.w * s;
        h = b0.h * s;
      } else if (sx) w = Math.max(MIN_SIDE, b0.w + sx * lx);
      else h = Math.max(MIN_SIDE, b0.h + sy * ly);
      // The opposite edge stays put: shift the centre by half the growth, rotated back
      const ox = (sx * (w - b0.w)) / 2;
      const oy = (sy * (h - b0.h)) / 2;
      const cx = b0.x + b0.w / 2 + ox * cos - oy * sin;
      const cy = b0.y + b0.h / 2 + ox * sin + oy * cos;
      return { ...b0, w, h, x: cx - w / 2, y: cy - h / 2 };
    });
  };

  const onRotateStart = (e: React.PointerEvent) => {
    start(e, (ev, b0, rect) => {
      const cx = rect.left + b0.x + b0.w / 2;
      const cy = rect.top + b0.y + b0.h / 2;
      let r = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      r = ((r % 360) + 360) % 360;
      // Snap to right angles when close
      const snap = Math.round(r / 90) * 90;
      if (Math.abs(r - snap) < 4) r = snap % 360;
      return { ...b0, r: Math.round(r * 10) / 10 };
    });
  };

  const radius = Math.hypot(box.w, box.h) / 2;
  const paperH = containerRef.current?.clientHeight ?? Infinity;
  // Action bar below the image, else above, else pinned inside the paper so it is never clipped
  const cy = box.y + box.h / 2;
  const below = cy + radius + 10;
  const above = cy - radius - 48;
  const barTop = below + 40 <= paperH ? below : above >= 8 ? above : Math.max(8, Math.min(below, paperH - 48));

  return (
    <>
      <div
        className={cn("pointer-events-auto absolute touch-none select-none", selected ? "cursor-move" : "cursor-pointer")}
        style={{ left: box.x, top: box.y, width: box.w, height: box.h, transform: `rotate(${box.r}deg)`, zIndex }}
        onPointerDown={onMoveStart}
      >
        {children}
        {selected && (
          <>
            <span className="pointer-events-none absolute -inset-px rounded-[3px] outline outline-2 outline-accent" />
            <span className="pointer-events-none absolute -top-7 left-1/2 h-7 w-px -translate-x-1/2 bg-accent" />
            <button
              type="button"
              aria-label={`Rotate ${label}`}
              onPointerDown={onRotateStart}
              className="absolute -top-11 left-1/2 grid size-7 -translate-x-1/2 cursor-grab touch-none place-items-center rounded-full border border-accent bg-white text-accent shadow"
            >
              <RotateCw size={13} />
            </button>
            {HANDLES.map(([sx, sy]) => (
              <span
                key={`${sx}${sy}`}
                role="presentation"
                onPointerDown={(e) => onResizeStart(e, sx, sy)}
                className={cn(
                  "absolute size-3.5 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 border-accent bg-white before:absolute before:-inset-2.5",
                  sx && sy ? "cursor-nwse-resize" : sx ? "cursor-ew-resize" : "cursor-ns-resize",
                )}
                style={{ left: `${(sx + 1) * 50}%`, top: `${(sy + 1) * 50}%` }}
              />
            ))}
          </>
        )}
      </div>
      {selected && (
        <div
          className="pointer-events-auto absolute z-[999] flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-canvas p-1 text-ink shadow-[var(--glass-shadow)]"
          style={{ left: box.x + box.w / 2, top: barTop }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {actions}
        </div>
      )}
    </>
  );
}
