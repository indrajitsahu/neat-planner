"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { initPlannerStore, usePlanner } from "@/store";
import { applyPalette } from "@/lib/themes";
import { initSync } from "@/lib/sync";
import { ViewModeBanner } from "./Account";
import { TopNav } from "./TopNav";
import { Footer } from "./Footer";

export function AppShell({ children }: { children: ReactNode }) {
  const hydrated = usePlanner((s) => s.hydrated);
  const theme = usePlanner((s) => s.settings.theme);
  const palette = usePlanner((s) => s.settings.palette);
  const pathname = usePathname();

  useEffect(() => initPlannerStore(), []);
  useEffect(() => {
    if (hydrated) return initSync();
  }, [hydrated]);

  useEffect(() => {
    if (hydrated) applyPalette(palette, theme);
  }, [theme, palette, hydrated]);

  return (
    <div className="flex min-h-screen flex-col">
      <div className="canvas-blobs" />
      <TopNav />
      <ViewModeBanner />
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-3 pb-6 pt-5 sm:px-6 lg:pb-8">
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
      <Footer />
    </div>
  );
}
