"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { create } from "zustand";
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Dumbbell,
  House,
  Plane,
  Trophy,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { BrandMark } from "@/components/shell/Brand";
import { useSync } from "@/lib/sync";
import { usePlanner } from "@/store";
import { openSignIn } from "@/features/friends/social";

const SEEN_KEY = "neat-welcome-seen";
const COLORS = ["#f59e0b", "#f43f5e", "#6366f1", "#14b8a6", "#84cc16", "#06b6d4", "#ec4899", "#facc15"];

const useWelcome = create<{ open: boolean }>(() => ({ open: false }));

// ---------- Confetti: one canvas over everything, removed when the pieces have fallen ----------
export function burstConfetti(from?: { x: number; y: number }, count = 140) {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas");
  const dpr = window.devicePixelRatio || 1;
  c.width = innerWidth * dpr;
  c.height = innerHeight * dpr;
  c.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:300";
  document.body.appendChild(c);
  const ctx = c.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const origins = from ? [from] : [{ x: innerWidth * 0.2, y: innerHeight * 0.35 }, { x: innerWidth * 0.8, y: innerHeight * 0.35 }];
  const parts = Array.from({ length: count }, (_, i) => {
    const o = origins[i % origins.length]!;
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * (from ? 2.2 : 1.6);
    const speed = 6 + Math.random() * 9;
    return {
      x: o.x,
      y: o.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 5 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.35,
      color: COLORS[i % COLORS.length]!,
      round: Math.random() < 0.3,
    };
  });
  const start = performance.now();
  const frame = (now: number) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = false;
    const fade = Math.max(0, 1 - (now - start - 1800) / 900);
    for (const p of parts) {
      p.vy += 0.28;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      if (p.y < innerHeight + 20) alive = true;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 2);
      ctx.restore();
    }
    if (alive && fade > 0) requestAnimationFrame(frame);
    else c.remove();
  };
  requestAnimationFrame(frame);
}

export function openWelcome(from?: { x: number; y: number }) {
  useWelcome.setState({ open: true });
  window.setTimeout(() => burstConfetti(from), from ? 0 : 250);
}

// ---------- Header button: "Welcome 🎉" with confetti specks drifting inside it ----------
const SPECKS = [
  { left: "12%", color: COLORS[0], delay: 0 },
  { left: "34%", color: COLORS[1], delay: 0.7 },
  { left: "58%", color: COLORS[2], delay: 1.4 },
  { left: "78%", color: COLORS[3], delay: 0.35 },
  { left: "90%", color: COLORS[6], delay: 1.05 },
];

export function WelcomeButton() {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => {
        const r = ref.current!.getBoundingClientRect();
        openWelcome({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
      aria-label="Welcome to Neat Planner"
      className="glass group relative flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full text-[13px] sm:w-auto sm:px-3.5 font-semibold transition hover:scale-[1.03] active:scale-95"
    >
      {SPECKS.map((s, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="pointer-events-none absolute top-0 size-1.5 rounded-[2px]"
          style={{ left: s.left, background: s.color }}
          initial={{ y: -6, opacity: 0, rotate: 0 }}
          animate={{ y: 44, opacity: [0, 1, 1, 0], rotate: 220 }}
          transition={{ duration: 2.6, delay: s.delay, repeat: Infinity, ease: "easeIn" }}
        />
      ))}
      <span className="relative hidden sm:inline">Welcome</span>
      <span className="relative text-base leading-none transition-transform group-hover:rotate-12">🎉</span>
    </button>
  );
}

// ---------- The popup ----------
const FEATURES: { icon: LucideIcon; title: string; text: string; color: string }[] = [
  { icon: House, title: "Today", text: "Your whole day on one bento board", color: "#f59e0b" },
  { icon: BriefcaseBusiness, title: "Work", text: "Tasks, due dates, reminders, files", color: "#6366f1" },
  { icon: CalendarDays, title: "Calendar", text: "Events and plans at a glance", color: "#14b8a6" },
  { icon: BookOpen, title: "Notebook", text: "Pages, sketches and a vision board", color: "#ec4899" },
  { icon: Wallet, title: "Money", text: "Budgets, bills and spending", color: "#84cc16" },
  { icon: Plane, title: "Travel", text: "Trips, maps and shared plans", color: "#06b6d4" },
  { icon: Dumbbell, title: "Fitness & care", text: "Workouts, habits, nutrition", color: "#f43f5e" },
  { icon: Users, title: "Friends", text: "Chat, share and compete", color: "#8b5cf6" },
];

export function WelcomeModal() {
  const open = useWelcome((s) => s.open);
  const user = useSync((s) => s.user);
  const hydrated = usePlanner((s) => s.hydrated);

  // First visit on this device: open once, with confetti
  useEffect(() => {
    if (!hydrated || localStorage.getItem(SEEN_KEY)) return;
    const id = window.setTimeout(() => openWelcome(), 700);
    return () => window.clearTimeout(id);
  }, [hydrated]);

  const close = () => {
    localStorage.setItem(SEEN_KEY, "1");
    useWelcome.setState({ open: false });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex overflow-y-auto bg-black/40 p-3 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && close()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-title"
            className="glass-strong relative m-auto w-full max-w-2xl overflow-hidden rounded-[32px] shadow-2xl"
            initial={{ opacity: 0, y: 30, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
          >
            {/* Soft colour glow behind the hero */}
            <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[130%] -translate-x-1/2 rounded-full opacity-60 blur-3xl" style={{ background: "radial-gradient(closest-side, #f59e0b55, #ec489933 55%, transparent)" }} />
            <button type="button" onClick={close} aria-label="Close" className="absolute right-4 top-4 z-10 grid size-9 place-items-center rounded-full text-ink-soft hover:bg-track hover:text-ink">
              <X size={17} />
            </button>

            <div className="relative px-5 pb-6 pt-7 text-center sm:px-10 sm:pt-9">
              <motion.div className="mx-auto w-fit" initial={{ rotate: -12, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.1 }}>
                <BrandMark size={52} />
              </motion.div>
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.2em] text-accent">Welcome to Neat Planner</p>
              <h2 id="welcome-title" className="mx-auto mt-2 max-w-md text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">
                Your whole life,{" "}
                <span className="bg-gradient-to-r from-[#f59e0b] via-[#ec4899] to-[#6366f1] bg-clip-text text-transparent">one calm place.</span>
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm text-ink-soft sm:text-[15px]">
                Stop juggling ten apps. Plan your day, your money, your trips and your goals here, and watch it all come together.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-2 text-left sm:grid-cols-4">
                {FEATURES.map((f, i) => (
                  <motion.div
                    key={f.title}
                    className="rounded-2xl bg-track/70 p-3"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 + i * 0.04 }}
                  >
                    <span className="grid size-8 place-items-center rounded-xl" style={{ background: `${f.color}22`, color: f.color }}>
                      <f.icon size={16} />
                    </span>
                    <p className="mt-2 text-[13px] font-semibold">{f.title}</p>
                    <p className="text-[11px] leading-snug text-ink-faint">{f.text}</p>
                  </motion.div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-accent/10 px-4 py-2.5 text-[13px]">
                <Trophy size={15} className="shrink-0 text-accent" />
                <span>
                  <b>Bonus:</b> sign in to sync every device and climb the Leaderboard.
                </span>
              </div>

              <div className="mt-6 flex flex-col-reverse items-center justify-center gap-2 sm:flex-row">
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      openSignIn();
                    }}
                    className="glass-strong h-12 w-full rounded-full px-6 text-sm font-semibold sm:w-auto"
                  >
                    Sign in to sync
                  </button>
                )}
                <button type="button" autoFocus onClick={close} className="group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-inverse px-7 text-sm font-semibold text-on-inverse shadow-lg transition hover:opacity-90 sm:w-auto">
                  Let&apos;s start planning <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
              <p className="mt-3 text-[11px] text-ink-faint">No setup needed. Your data stays private.</p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
