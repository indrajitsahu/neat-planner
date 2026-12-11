"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// Floating layer for menus: rendered in <body> so modals and cards with overflow never clip it.
export function Popover({
  open,
  anchorRef,
  onClose,
  align = "left",
  className,
  children,
}: {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: "left" | "right";
  className?: string;
  children: ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number; minWidth: number; up: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      const menuH = menuRef.current?.offsetHeight ?? 220;
      const up = r.bottom + 6 + menuH > window.innerHeight && r.top - 6 - menuH > 0;
      setPos({
        top: up ? r.top - 6 - menuH : r.bottom + 6,
        ...(align === "right" ? { right: window.innerWidth - r.right } : { left: r.left }),
        minWidth: r.width,
        up,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, align, anchorRef]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !anchorRef.current?.contains(t)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), onClose());
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key, true);
    };
  }, [open, onClose, anchorRef]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.12 }}
          style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left, right: pos?.right, minWidth: pos?.minWidth }}
          className={cn(
            "z-[80] max-h-72 overflow-y-auto rounded-2xl border border-line bg-canvas p-1 text-[13px] text-ink shadow-[var(--glass-shadow)]",
            className,
          )}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  dot?: string; // colour shown before the label
  hint?: string; // muted text after the label, menu only
}

// Theme-aware replacement for <select>. Controlled (value/onChange) or uncontrolled (defaultValue + name for forms).
export function Select<T extends string>({
  value,
  defaultValue,
  onChange,
  options,
  name,
  ariaLabel,
  className,
  align = "left",
  showChevron = true,
}: {
  value?: T;
  defaultValue?: T;
  onChange?: (v: T) => void;
  options: SelectOption<T>[];
  name?: string;
  ariaLabel: string;
  className?: string;
  align?: "left" | "right";
  showChevron?: boolean;
}) {
  const [inner, setInner] = useState<T>(defaultValue ?? options[0]?.value);
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = options.find((o) => o.value === current);

  const choose = (v: T) => {
    setInner(v);
    onChange?.(v);
    setOpen(false);
    triggerRef.current?.focus();
  };
  const openMenu = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(e) => {
          if (!open) {
            if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
              e.preventDefault();
              openMenu();
            }
            return;
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            choose(options[active].value);
          } else if (e.key === "Tab") setOpen(false);
        }}
        className={cn(
          "flex h-10 w-full min-w-0 items-center gap-2 rounded-xl border border-line bg-glass-strong px-3 text-left text-sm shadow-sm outline-none transition hover:bg-track focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/20",
          className,
        )}
      >
        {selected?.dot && <span className="size-2 shrink-0 rounded-full" style={{ background: selected.dot }} />}
        <span className="min-w-0 flex-1 truncate">{selected?.label}</span>
        {showChevron && <ChevronDown size={14} className={cn("shrink-0 opacity-60 transition-transform", open && "rotate-180")} />}
      </button>
      {name && <input type="hidden" name={name} value={current} />}
      <Popover open={open} anchorRef={triggerRef} onClose={() => setOpen(false)} align={align}>
        <ul role="listbox" id={id} aria-label={ariaLabel}>
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === current}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(o.value)}
              className={cn("flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5", i === active && "bg-track")}
            >
              {o.dot && <span className="size-2 shrink-0 rounded-full" style={{ background: o.dot }} />}
              <span className="flex-1 whitespace-nowrap">{o.label}</span>
              {o.hint && <span className="whitespace-nowrap text-xs text-ink-faint">{o.hint}</span>}
              {o.value === current && <Check size={13} className="text-ink-soft" />}
            </li>
          ))}
        </ul>
      </Popover>
    </>
  );
}
