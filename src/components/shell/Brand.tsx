"use client";

import { motion } from "framer-motion";

// Neat Planner mark: a rounded tile with a bold N whose last stroke ends in a tick, plus a spark
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="np-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--pink)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#np-grad)" />
      <path d="M9 23V9.5l9.5 12L23 14" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 5.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="#fff" />
    </svg>
  );
}

// Concentric day rings for the Today hero: outer to inner = levels[0..]
export function DayRings({ levels, size = 132 }: { levels: { color: string; value: number }[]; size?: number }) {
  const stroke = size * 0.085;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      {levels.map((l, i) => {
        const r = size / 2 - stroke / 2 - i * (stroke + 4);
        const c = 2 * Math.PI * r;
        return (
          <g key={i}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={l.color} strokeOpacity={0.16} strokeWidth={stroke} />
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={l.color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={c}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: c - (c * l.value) / 100 }}
              transition={{ type: "spring", stiffness: 80, damping: 18, delay: i * 0.08 }}
            />
          </g>
        );
      })}
    </svg>
  );
}
