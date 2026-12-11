"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flower2,
  Grid2x2,
  GripVertical,
  House,
  LayoutGrid,
  LifeBuoy,
  Moon,
  Plane,
  Scale,
  ShoppingBasket,
  SlidersHorizontal,
  Trophy,
  Sun,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { usePlanner } from "@/store";
import { orderTabs } from "@/lib/tabs";
import { SHELL, cn } from "@/lib/utils";
import { BrandMark } from "./Brand";
import { AccountButton, SyncBadge } from "./Account";
import { useCurrency } from "@/lib/fx";
import { Popover, Select } from "@/components/Select";
import { Modal } from "@/components/ui";
import { useTranslation } from "@/i18n";
import { LANGUAGES, type Lang } from "@/i18n/translations";
import { NotificationBell } from "@/features/notifications/NotificationCenter";
import { openBoard } from "@/features/friends/social";
import { WelcomeButton } from "@/features/welcome/Welcome";

export const TAB_ICONS: Record<string, LucideIcon> = {
  today: House,
  work: BriefcaseBusiness,
  calendar: CalendarDays,
  travel: Plane,
  groceries: ShoppingBasket,
  "self-care": Flower2,
  fitness: Dumbbell,
  notebook: BookOpen,
  money: Wallet,
  rules: Scale,
  friends: Users,
};

const useTabs = () => orderTabs(usePlanner((s) => s.settings.navTabOrder));

// Phones: dark floating dock with the first four tabs and a More sheet for the rest
function MobileDock() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const tabs = useTabs();
  const [more, setMore] = useState(false);
  const [arrange, setArrange] = useState(false);
  const dock = tabs.slice(0, 4);
  const rest = tabs.slice(4);
  const inRest = rest.some((x) => pathname === `/${x.slug}`);
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <AnimatePresence>
        {more && (
          <>
            <motion.div className="fixed inset-0 bg-black/20 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)} />
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="relative mx-auto mb-2 grid max-w-sm grid-cols-3 gap-2 rounded-[24px] bg-inverse p-3 text-on-inverse shadow-2xl"
            >
              {rest.map((x) => {
                const Icon = TAB_ICONS[x.slug]!;
                const active = pathname === `/${x.slug}`;
                return (
                  <Link
                    key={x.slug}
                    href={`/${x.slug}`}
                    onClick={() => setMore(false)}
                    className={cn("flex flex-col items-center gap-1.5 rounded-2xl py-3 text-xs font-medium", active ? "bg-on-inverse text-inverse" : "bg-on-inverse/10")}
                  >
                    <Icon size={18} />
                    {t(x.label)}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMore(false);
                  setArrange(true);
                }}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-on-inverse/30 py-3 text-xs font-medium"
              >
                <SlidersHorizontal size={18} />
                {t("Rearrange tabs")}
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <nav aria-label="Sections" className="relative mx-auto flex max-w-sm items-center justify-between gap-1 rounded-full bg-inverse p-1.5 text-on-inverse shadow-2xl">
        {dock.map(({ slug, label }) => {
          const Icon = TAB_ICONS[slug]!;
          const active = pathname === `/${slug}`;
          return (
            <Link
              key={slug}
              href={`/${slug}`}
              aria-label={t(label)}
              aria-current={active ? "page" : undefined}
              className={cn("relative flex h-11 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold", active ? "px-4" : "w-11 opacity-70")}
            >
              {active && <motion.span layoutId="dock-pill" className="absolute inset-0 rounded-full bg-on-inverse" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <Icon size={18} className={cn("relative", active && "text-inverse")} />
              {active && <span className="relative text-inverse">{t(label)}</span>}
            </Link>
          );
        })}
        <button
          type="button"
          aria-label="More sections"
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
          className={cn("grid size-11 place-items-center rounded-full", more || inRest ? "bg-on-inverse text-inverse" : "opacity-70")}
        >
          {more ? <X size={18} /> : <Grid2x2 size={18} />}
        </button>
      </nav>
      <Modal open={arrange} onClose={() => setArrange(false)} title="Rearrange tabs">
        <TabOrder onDone={() => setArrange(false)} />
      </Modal>
    </div>
  );
}

function TabLinks() {
  const pathname = usePathname();
  const { t: tr } = useTranslation();
  const tabs = useTabs();
  return (
    <nav className="flex w-max items-center gap-0.5" aria-label="Sections">
      {tabs.map((t) => {
        const active = pathname === `/${t.slug}`;
        const Icon = TAB_ICONS[t.slug]!;
        return (
          <Link
            key={t.slug}
            href={`/${t.slug}`}
            aria-current={active ? "page" : undefined}
            data-active={active || undefined}
            className={cn(
              "relative flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[13.5px] font-medium transition-colors",
              active ? "text-on-inverse" : "text-ink-soft hover:text-ink",
            )}
          >
            {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-inverse" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <Icon size={15} className="relative shrink-0" aria-hidden />
            <span className="relative">{tr(t.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

// Tab strip with < > buttons so every tab is reachable without shift+scroll
function TabStrip() {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const update = () => {
    const el = ref.current;
    if (el) setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    ro.observe(el.firstElementChild!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = ref.current;
    const tab = el?.querySelector<HTMLElement>("[data-active]");
    if (!el || !tab) return;
    if (tab.offsetLeft < el.scrollLeft || tab.offsetLeft + tab.offsetWidth > el.scrollLeft + el.clientWidth)
      el.scrollTo({ left: tab.offsetLeft - el.clientWidth / 2 + tab.offsetWidth / 2, behavior: "smooth" });
  }, [pathname]);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * Math.max(200, ref.current.clientWidth * 0.6), behavior: "smooth" });
  const arrow = (dir: -1 | 1, enabled: boolean) => (
    <button
      type="button"
      onClick={() => scroll(dir)}
      disabled={!enabled}
      aria-label={dir < 0 ? "Scroll tabs left" : "Scroll tabs right"}
      className="grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition hover:bg-track hover:text-ink disabled:pointer-events-none disabled:opacity-25"
    >
      {dir < 0 ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
    </button>
  );
  return (
    <div className="glass flex h-11 min-w-0 flex-1 items-center rounded-full p-1">
      {arrow(-1, edge.left)}
      <div ref={ref} onScroll={update} className="no-scrollbar min-w-0 flex-1 overflow-x-auto">
        <TabLinks />
      </div>
      {arrow(1, edge.right)}
    </div>
  );
}

const roundBtn = (open: boolean) =>
  cn("glass grid size-11 shrink-0 place-items-center rounded-full transition", open ? "!bg-inverse text-on-inverse" : "text-ink-soft hover:text-ink");

// 9-dot launcher: every tab as an icon tile, with an edit mode to reorder them in place
function Launcher() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const tabs = useTabs();
  const setSetting = usePlanner((s) => s.setSetting);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const order = tabs.map((x) => x.slug as string);
  const move = (i: number, j: number) => j >= 0 && j < order.length && setSetting({ navTabOrder: arrayMove(order, i, j) });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const headBtn = "flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold transition";
  return (
    <>
      <button ref={ref} type="button" onClick={() => setOpen((o) => !o)} aria-label="All sections" aria-expanded={open} title={t("All sections")} className={roundBtn(open)}>
        <LayoutGrid size={18} />
      </button>
      <Popover
        open={open}
        anchorRef={ref}
        onClose={() => {
          setOpen(false);
          setEditing(false);
        }}
        className="max-h-none w-[312px] rounded-[24px] p-3"
      >
        <div className="flex items-center gap-1 pb-2 pl-1">
          <p className="flex-1 text-xs font-semibold text-ink-faint">{t(editing ? "Rearrange tabs" : "All sections")}</p>
          {editing ? (
            <>
              <button type="button" onClick={() => setSetting({ navTabOrder: undefined })} className={cn(headBtn, "text-ink-soft hover:bg-track hover:text-ink")}>
                {t("Reset")}
              </button>
              <button type="button" onClick={() => setEditing(false)} className={cn(headBtn, "bg-accent text-white")}>
                <Check size={12} /> {t("Done")}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setEditing(true)} aria-label="Edit tab order" className={cn(headBtn, "text-ink-soft hover:bg-track hover:text-ink")}>
              <Pencil size={11} /> {t("Edit")}
            </button>
          )}
        </div>
        {editing ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={({ active, over }) => over && active.id !== over.id && move(order.indexOf(String(active.id)), order.indexOf(String(over.id)))}
          >
            <SortableContext items={order} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-3 gap-2">
                {tabs.map((x, i) => (
                  <EditTile key={x.slug} id={x.slug} label={t(x.label)} first={i === 0} last={i === tabs.length - 1} onPrev={() => move(i, i - 1)} onNext={() => move(i, i + 1)} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {tabs.map((x) => {
              const Icon = TAB_ICONS[x.slug]!;
              const active = pathname === `/${x.slug}`;
              return (
                <Link
                  key={x.slug}
                  href={`/${x.slug}`}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-2xl py-3 text-xs font-medium transition",
                    active ? "bg-inverse text-on-inverse" : "bg-track/60 hover:-translate-y-0.5 hover:bg-track",
                  )}
                >
                  <Icon size={19} />
                  {t(x.label)}
                </Link>
              );
            })}
          </div>
        )}
        {!editing && (
          <div className="mt-2 flex justify-center gap-5 border-t border-line pt-2.5 text-xs font-medium text-ink-soft">
            <Link
              href="/friends?view=leaderboard"
              onClick={() => {
                setOpen(false);
                openBoard();
              }} className="flex items-center gap-1.5 hover:text-ink">
              <Trophy size={13} /> {t("Leaderboard")}
            </Link>
            <Link href="/help" onClick={() => setOpen(false)} className="flex items-center gap-1.5 hover:text-ink">
              <LifeBuoy size={13} /> {t("Help")}
            </Link>
          </div>
        )}
      </Popover>
    </>
  );
}

function EditTile({ id, label, first, last, onPrev, onNext }: { id: string; label: string; first: boolean; last: boolean; onPrev: () => void; onNext: () => void }) {
  const { setNodeRef, listeners, attributes, transform, transition, isDragging } = useSortable({ id });
  const Icon = TAB_ICONS[id]!;
  const arrow = "grid size-6 place-items-center rounded-full text-ink-faint hover:bg-canvas hover:text-ink disabled:invisible";
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative flex touch-none flex-col items-center gap-1 rounded-2xl border border-dashed border-accent/40 bg-track/60 pb-1 pt-2.5 text-xs font-medium", isDragging && "z-10 cursor-grabbing border-solid bg-canvas shadow-xl")}
    >
      <span {...listeners} {...attributes} aria-label={`Drag ${label}`} className="flex cursor-grab flex-col items-center gap-1 outline-none">
        <GripVertical size={11} className="absolute left-1 top-1 text-ink-faint" />
        <Icon size={18} />
        {label}
      </span>
      <span className="flex gap-1">
        <button type="button" onClick={onPrev} disabled={first} aria-label={`Move ${label} earlier`} className={arrow}>
          <ChevronLeft size={13} />
        </button>
        <button type="button" onClick={onNext} disabled={last} aria-label={`Move ${label} later`} className={arrow}>
          <ChevronRight size={13} />
        </button>
      </span>
    </div>
  );
}

function Arranger() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} type="button" onClick={() => setOpen((o) => !o)} aria-label="Rearrange tabs" aria-expanded={open} title={t("Rearrange tabs")} className={roundBtn(open)}>
        <SlidersHorizontal size={17} />
      </button>
      <Popover open={open} anchorRef={ref} onClose={() => setOpen(false)} align="right" className="max-h-none w-[320px] rounded-[24px] p-3">
        <p className="px-1 text-sm font-semibold">{t("Rearrange tabs")}</p>
        <p className="px-1 pb-2.5 text-xs text-ink-faint">{t("Drag or use arrows to set your preferred tab order")}</p>
        <TabOrder onDone={() => setOpen(false)} />
      </Popover>
    </>
  );
}

// Drag rows or use the arrows; every move updates the navbar right away
function TabOrder({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const tabs = useTabs();
  const setSetting = usePlanner((s) => s.setSetting);
  const order = tabs.map((x) => x.slug as string);
  const save = (next: string[]) => setSetting({ navTabOrder: next });
  const move = (i: number, j: number) => save(arrayMove(order, i, j));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => over && active.id !== over.id && move(order.indexOf(String(active.id)), order.indexOf(String(over.id)))}
      >
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1">
            {tabs.map((x, i) => (
              <OrderRow key={x.slug} id={x.slug} label={t(x.label)} first={i === 0} last={i === tabs.length - 1} onUp={() => move(i, i - 1)} onDown={() => move(i, i + 1)} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div className="mt-3 flex gap-2 border-t border-line pt-3">
        <button type="button" onClick={() => setSetting({ navTabOrder: undefined })} className="h-9 flex-1 rounded-xl bg-track text-xs font-semibold text-ink-soft hover:text-ink">
          {t("Reset default")}
        </button>
        <button type="button" onClick={onDone} className="h-9 flex-1 rounded-xl bg-accent text-xs font-semibold text-white">
          {t("Done")}
        </button>
      </div>
    </>
  );
}

function OrderRow({ id, label, first, last, onUp, onDown }: { id: string; label: string; first: boolean; last: boolean; onUp: () => void; onDown: () => void }) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, transform, transition, isDragging } = useSortable({ id });
  const Icon = TAB_ICONS[id]!;
  const arrow = "grid size-7 place-items-center rounded-lg text-ink-faint hover:bg-track hover:text-ink disabled:pointer-events-none disabled:opacity-25";
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("flex items-center gap-2 rounded-xl bg-track/50 py-1 pl-1 pr-1.5", isDragging && "relative z-10 bg-canvas shadow-xl ring-1 ring-accent/40")}
    >
      <button ref={setActivatorNodeRef} type="button" aria-label={`Drag ${label}`} className="grid h-7 w-6 cursor-grab touch-none place-items-center text-ink-faint active:cursor-grabbing" {...listeners} {...attributes}>
        <GripVertical size={14} />
      </button>
      <Icon size={15} className="shrink-0 text-ink-soft" />
      <span className="flex-1 text-[13px] font-medium">{label}</span>
      <button type="button" onClick={onUp} disabled={first} aria-label={`Move ${label} up`} className={arrow}>
        <ArrowUp size={14} />
      </button>
      <button type="button" onClick={onDown} disabled={last} aria-label={`Move ${label} down`} className={arrow}>
        <ArrowDown size={14} />
      </button>
    </li>
  );
}

export function TopNav() {
  const theme = usePlanner((s) => s.settings.theme);
  const { currency, rate, live } = useCurrency();
  const setTheme = usePlanner((s) => s.setTheme);
  const setCurrency = usePlanner((s) => s.setCurrency);
  const setSetting = usePlanner((s) => s.setSetting);
  const { t, lang } = useTranslation();
  const row1 = useRef<HTMLDivElement>(null);
  const [row1H, setRow1H] = useState(0);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const el = row1.current!;
    const ro = new ResizeObserver(() => setRow1H(el.offsetHeight));
    ro.observe(el);
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      setHidden(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const plain = "grid h-9 min-w-9 place-items-center rounded-full px-2.5 text-[13px] font-semibold transition hover:bg-track";

  return (
    <>
      {/* Row 1 slides away on scroll down; row 2 (tabs) stays pinned */}
      <header className="sticky top-0 z-40 transition-transform duration-300 ease-out" style={{ transform: hidden ? `translateY(-${row1H}px)` : undefined }}>
        <div ref={row1} className={cn(SHELL, "flex items-center gap-2 pt-3 transition-opacity duration-300 sm:gap-3 sm:pt-4", hidden && "pointer-events-none opacity-0")}>
          <Link href="/today" aria-label="Neat Planner home" className="glass flex h-11 shrink-0 items-center gap-2 rounded-full pl-1.5 pr-1.5 sm:pr-4">
            <BrandMark size={32} />
            <span className="hidden text-[15px] font-bold tracking-tight sm:inline">Neat Planner</span>
          </Link>
          <WelcomeButton />
          {/* Right utilities share one pill, mirroring the logo pill */}
          <div className="glass ml-auto flex h-11 min-w-0 items-center gap-0.5 rounded-full p-1">
            <button
              type="button"
              onClick={() => setCurrency(currency === "INR" ? "USD" : "INR")}
              aria-label={`Currency: ${currency}. Switch currency`}
              title={`1 USD = ${rate.toFixed(2)} INR${live ? "" : " (offline estimate)"}`}
              className={plain}
            >
              {currency === "INR" ? "₹" : "$"}
            </button>
            <Select
              ariaLabel="Language"
              value={lang}
              onChange={(v: Lang) => setSetting({ language: v })}
              align="right"
              className="h-9 w-auto shrink-0 gap-1 rounded-full border-0 bg-transparent px-2.5 text-[13px] font-semibold hover:bg-track [&>span]:overflow-visible"
              options={LANGUAGES.map((l) => ({ value: l.code, label: l.label, hint: l.name }))}
            />
            <button
              type="button"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium transition hover:bg-track"
            >
              <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }}>
                {theme === "light" ? <Sun size={15} /> : <Moon size={15} />}
              </motion.span>
              <span className="hidden sm:inline">{t(theme === "light" ? "Light" : "Dark")}</span>
            </button>
            <NotificationBell />
            <SyncBadge />
            <AccountButton />
          </div>
        </div>
        <div className={cn(SHELL, "hidden items-center gap-2 pt-2 md:flex")}>
          <Launcher />
          <TabStrip />
          <Arranger />
        </div>
      </header>

      <MobileDock />
    </>
  );
}
