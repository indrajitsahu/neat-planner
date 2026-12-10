"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { usePlanner } from "@/store";
import { TABS } from "@/lib/tabs";
import { cn } from "@/lib/utils";
import { PebbleLogo } from "./PebbleLogo";
import { AccountButton, SyncBadge } from "./Account";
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
            <SyncBadge />
            <AccountButton />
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
