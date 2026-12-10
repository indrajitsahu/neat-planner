"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { initPlannerStore, usePlanner } from "@/store";
import { TopNav } from "./TopNav";

export function AppShell({ children }: { children: ReactNode }) {
  const hydrated = usePlanner((s) => s.hydrated);
  const theme = usePlanner((s) => s.settings.theme);
  const pathname = usePathname();

  useEffect(() => initPlannerStore(), []);

  useEffect(() => {
    if (hydrated) document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme, hydrated]);

  return (
    <>
      <div className="canvas-blobs" />
      <TopNav />
      <main className="mx-auto max-w-[1240px] px-3 pb-28 pt-5 sm:px-6 lg:pb-12">
        {hydrated ? (
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            {children}
          </motion.div>
        ) : (
          <div className="glass h-64 animate-pulse rounded-[28px]" aria-busy="true" />
        )}
      </main>
    </>
  );
}
