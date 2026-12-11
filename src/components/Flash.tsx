"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CircleAlert, X } from "lucide-react";
import { create } from "zustand";

// Short one-line messages (rejected files, sign-out notices) shown above everything
const useFlash = create<{ text: string | null; n: number }>(() => ({ text: null, n: 0 }));
export const flash = (text: string) => useFlash.setState((s) => ({ text, n: s.n + 1 }));

export function Flash() {
  const { text, n } = useFlash();
  useEffect(() => {
    if (!text) return;
    const id = window.setTimeout(() => useFlash.setState({ text: null }), 4500);
    return () => window.clearTimeout(id);
  }, [text, n]);
  return (
    <AnimatePresence>
      {text && (
        <motion.div
          key={n}
          role="status"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          className="fixed bottom-24 left-1/2 z-[95] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-inverse py-2.5 pl-3.5 pr-2 text-sm text-on-inverse shadow-2xl md:bottom-6"
        >
          <CircleAlert size={16} className="shrink-0" />
          <span>{text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => useFlash.setState({ text: null })} className="grid size-7 shrink-0 place-items-center rounded-full opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
