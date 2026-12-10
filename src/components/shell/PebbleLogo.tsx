"use client";

import { motion } from "framer-motion";

// Three stacked stones; each fills with its category colour as the day progresses.
export function PebbleStack({
  levels,
  size = 120,
}: {
  levels: { color: string; value: number }[]; // bottom -> top, value 0-100
  size?: number;
}) {
  const stones = [
    { cx: 60, cy: 92, rx: 44, ry: 18 },
    { cx: 58, cy: 62, rx: 32, ry: 14 },
    { cx: 61, cy: 38, rx: 22, ry: 11 },
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <ellipse cx="60" cy="112" rx="42" ry="5" fill="var(--ink)" opacity="0.08" />
      {stones.map((st, i) => {
        const lvl = levels[i] ?? { color: "var(--ink-faint)", value: 0 };
        return (
          <g key={i}>
            <ellipse {...st} fill="var(--track)" />
            <motion.ellipse
              {...st}
              fill={lvl.color}
              initial={{ opacity: 0.15 }}
              animate={{ opacity: 0.25 + (lvl.value / 100) * 0.75 }}
              transition={{ duration: 0.6, delay: i * 0.08 }}
            />
            <ellipse
              cx={st.cx - st.rx * 0.3}
              cy={st.cy - st.ry * 0.45}
              rx={st.rx * 0.45}
              ry={st.ry * 0.25}
              fill="white"
              opacity="0.35"
            />
          </g>
        );
      })}
    </svg>
  );
}

export function PebbleLogo() {
  return (
    <PebbleStack
      size={30}
      levels={[
        { color: "var(--sage)", value: 100 },
        { color: "var(--pink)", value: 100 },
        { color: "var(--accent)", value: 100 },
      ]}
    />
  );
}
