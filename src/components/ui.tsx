"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Ellipsis, X } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">) {
  // focus-within lifts the card so an open row menu is not covered by the next card
  return <section className={cn("glass relative rounded-[28px] p-5 hover:z-10 focus-within:z-20 sm:p-6", className)} {...props} />;
}

export function CardHeader({
  title,
  meta,
  action,
  className,
}: {
  title: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3", className)}>
      <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
      <div className="flex items-center gap-2">
        {meta !== undefined && <span className="text-xs text-ink-soft tabular-nums">{meta}</span>}
        {action}
      </div>
    </div>
  );
}

export function ProgressBar({ value, color = "var(--accent)" }: { value: number; color?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-track">
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }}
      />
    </div>
  );
}

export function ProgressRing({
  value,
  size = 36,
  stroke = 3,
  color = "currentColor",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * value) / 100 }}
          transition={{ type: "spring", stiffness: 90, damping: 18 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-xs font-medium tabular-nums">
        {children}
      </div>
    </div>
  );
}

export type CheckState = "empty" | "done" | "skipped";

export function CheckCircle({
  state,
  onClick,
  label,
  size = 26,
}: {
  state: CheckState;
  onClick: () => void;
  label: string;
  size?: number;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={state === "done"}
      whileTap={{ scale: 0.85 }}
      className={cn(
        "grid shrink-0 place-items-center rounded-full border transition-colors",
        state === "done" && "border-transparent bg-sage text-white",
        state === "skipped" && "border-danger/60 text-danger",
        state === "empty" && "border-ink-faint/50 hover:border-ink-soft",
      )}
      style={{ width: size, height: size }}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {state !== "empty" && (
          <motion.span
            key={state}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 25 }}
          >
            {state === "done" ? <Check size={size * 0.55} strokeWidth={3} /> : <X size={size * 0.5} strokeWidth={2.5} />}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function IconButton({
  className,
  variant = "solid",
  ...props
}: ComponentProps<"button"> & { variant?: "solid" | "ghost" }) {
  return (
    <button
      type="button"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full transition active:scale-90",
        variant === "solid" && "bg-inverse text-on-inverse hover:opacity-85",
        variant === "ghost" && "glass-strong text-ink-soft hover:text-ink",
        className,
      )}
      {...props}
    />
  );
}

export function PillButton({ className, active, ...props }: ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "h-8 rounded-full px-3.5 text-[13px] font-medium transition",
        active ? "bg-inverse text-on-inverse" : "glass-strong text-ink-soft hover:text-ink",
        className,
      )}
      {...props}
    />
  );
}

export function RowMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="More actions"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-7 place-items-center rounded-full text-ink-faint transition hover:bg-track hover:text-ink"
      >
        <Ellipsis size={16} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="glass-strong absolute right-0 top-8 z-30 min-w-32 rounded-xl p-1 text-sm"
          >
            {items.map((it) => (
              <button
                key={it.label}
                type="button"
                onClick={() => {
                  setOpen(false);
                  it.onClick();
                }}
                className={cn(
                  "block w-full rounded-lg px-3 py-1.5 text-left hover:bg-track",
                  it.danger && "text-danger",
                )}
              >
                {it.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// One clean focus state: border turns accent + soft ring flush against it (no outline offset)
export const inputCls =
  "h-10 w-full min-w-0 rounded-xl border border-line bg-glass-strong px-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-ink-faint focus:border-accent focus:ring-[3px] focus:ring-accent/20";

// Height-animated container for inline add forms. The -m-1/p-1 pair gives focus
// rings room inside overflow-hidden, and overflow is released once open.
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const [settled, setSettled] = useState(false);
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          onAnimationStart={() => setSettled(false)}
          onAnimationComplete={() => setSettled(open)}
          className={cn("-m-1", settled ? "overflow-visible" : "overflow-hidden")}
        >
          <div className="p-1">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-md",
  overlayClassName,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  width?: string;
  overlayClassName?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (typeof document === "undefined") return null;
  // Portal: page transitions use transforms, which would trap position:fixed
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className={cn("fixed inset-0 z-50 grid place-items-end bg-black/25 p-3 backdrop-blur-sm sm:place-items-center", overlayClassName)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            className={cn("glass-strong max-h-[90dvh] w-full overflow-y-auto rounded-[28px] p-5 sm:p-6", width)}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
              <IconButton variant="ghost" aria-label="Close" onClick={onClose}>
                <X size={16} />
              </IconButton>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Chip({
  active,
  color,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { active?: boolean; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition active:scale-95",
        active ? "border-transparent bg-inverse text-on-inverse" : "border-line bg-glass-strong text-ink-soft hover:text-ink",
        className,
      )}
      {...props}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="glass inline-flex rounded-full p-1">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          aria-pressed={value === o}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition",
            value === o ? "bg-inverse text-on-inverse" : "text-ink-soft hover:text-ink",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-ink-soft">{label}</span>
      {children}
    </label>
  );
}

export function PrimaryButton({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "h-11 w-full rounded-2xl bg-inverse text-sm font-semibold text-on-inverse transition hover:opacity-90 active:scale-[0.99] disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}

export function DateNav({
  label,
  onPrev,
  onNext,
  onToday,
  todayLabel = "Today",
  isToday,
}: {
  label: ReactNode;
  onPrev: () => void;
  onNext: () => void;
  onToday?: () => void;
  todayLabel?: string;
  isToday?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <IconButton variant="ghost" aria-label="Previous" onClick={onPrev}>
        <ChevronLeft size={16} />
      </IconButton>
      <span className="min-w-32 text-center text-[15px] font-semibold tracking-tight sm:text-xl">{label}</span>
      <IconButton variant="ghost" aria-label="Next" onClick={onNext}>
        <ChevronRight size={16} />
      </IconButton>
      {onToday && (
        <PillButton onClick={onToday} disabled={isToday}>
          {todayLabel}
        </PillButton>
      )}
    </div>
  );
}

export function Strike({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className={cn("transition-colors", on && "text-ink-faint line-through decoration-ink-faint/70")}>
      {children}
    </span>
  );
}
