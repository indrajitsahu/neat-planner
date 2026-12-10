"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Moon, Sun, HardDrive, UserRound, LogIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePlanner } from "@/store";
import { TABS } from "@/lib/tabs";
import { cn } from "@/lib/utils";
import { PebbleLogo } from "./PebbleLogo";
import { useCurrency } from "@/lib/fx";

function TabLinks({ layoutId, className }: { layoutId: string; className?: string }) {
  const pathname = usePathname();
  return (
    <nav className={cn("flex items-center gap-0.5", className)} aria-label="Sections">
      {TABS.map((t) => {
        const active = pathname === `/${t.slug}`;
        return (
          <Link
            key={t.slug}
            href={`/${t.slug}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative shrink-0 rounded-full px-3.5 py-2 text-[13.5px] font-medium transition-colors",
              active ? "text-on-inverse" : "text-ink-soft hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-inverse"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Account"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="glass-strong grid size-9 place-items-center rounded-full text-ink-soft hover:text-ink"
      >
        <UserRound size={17} />
      </button>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="glass-strong absolute right-0 top-11 z-50 w-56 rounded-2xl p-2 text-sm"
        >
          <p className="px-3 py-2 text-xs text-ink-soft">Guest - data saved on this device</p>
          <button
            type="button"
            disabled
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-ink-faint"
          >
            <LogIn size={15} /> Sign in (coming in Phase 4)
          </button>
        </motion.div>
      )}
    </div>
  );
}

export function TopNav() {
  const theme = usePlanner((s) => s.settings.theme);
  const { currency, rate, live } = useCurrency();
  const setTheme = usePlanner((s) => s.setTheme);
  const setCurrency = usePlanner((s) => s.setCurrency);

  return (
    <>
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-5">
        <div className="mx-auto flex max-w-[1240px] items-center gap-2 sm:gap-3">
          <Link
            href="/today"
            aria-label="Neat Planner home"
            className="glass grid size-11 shrink-0 place-items-center rounded-full"
          >
            <PebbleLogo />
          </Link>

          <div className="glass no-scrollbar hidden min-w-0 overflow-x-auto rounded-full p-1 lg:block">
            <TabLinks layoutId="nav-pill-desktop" />
          </div>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setCurrency(currency === "INR" ? "USD" : "INR")}
              aria-label={`Currency: ${currency}. Switch currency`}
              title={`1 USD = ${rate.toFixed(2)} INR${live ? "" : " (offline estimate)"}`}
              className="glass-strong h-9 min-w-9 rounded-full px-3 text-[13px] font-semibold"
            >
              {currency === "INR" ? "₹" : "$"}
            </button>
            <button
              type="button"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              className="glass-strong flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium"
            >
              <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }}>
                {theme === "light" ? <Sun size={15} /> : <Moon size={15} />}
              </motion.span>
              <span className="hidden sm:inline">{theme === "light" ? "Light" : "Dark"}</span>
            </button>
            <span
              title="Saved on this device. Cloud sync arrives in Phase 4."
              className="hidden items-center gap-1.5 px-1 text-xs text-ink-faint sm:flex"
            >
              <HardDrive size={13} /> Local
            </span>
            <ProfileMenu />
          </div>
        </div>
      </header>

      {/* Below lg: tabs move to a floating, scrollable bottom bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="glass-strong no-scrollbar mx-auto max-w-fit overflow-x-auto rounded-full p-1">
          <TabLinks layoutId="nav-pill-mobile" />
        </div>
      </div>
    </>
  );
}
