"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { LoaderCircle, MessageCircle, UserMinus } from "lucide-react";
import type { TripMember } from "@/lib/types";
import { cn } from "@/lib/utils";
import { flash } from "@/components/Flash";
import { useShellUI } from "@/features/friends/social";
import { Avatar } from "./shared";

const MAX = 5;

// Overlapping crew avatars in the trip hero; opens a list of everyone on the trip
export function CrewStack({ crew, canRemove, onRemove }: { crew: TripMember[]; canRemove: boolean; onRemove: (email: string) => Promise<void> }) {
  const router = useRouter();
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const [busy, setBusy] = useState<string | null>(null);

  // The hero clips its children, so the list lives on <body> at the button's position
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor.current!.getBoundingClientRect();
      setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !panel.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const message = (m: TripMember) => {
    useShellUI.setState({ chatWith: m.email!.toLowerCase(), chatName: m.name });
    setOpen(false);
    router.push("/friends");
  };

  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Trip crew, ${crew.length} ${crew.length === 1 ? "person" : "people"}`}
        aria-expanded={open}
        className="flex items-center rounded-full bg-white/85 p-1 shadow-md backdrop-blur transition hover:bg-white"
      >
        <span className="flex -space-x-2">
          {crew.slice(0, MAX).map((m) => (
            <span key={m.email ?? m.name} title={m.email ? `${m.name} - ${m.email}` : m.name} className="rounded-full">
              <Avatar m={m} size={28} ring="#fff" />
            </span>
          ))}
          {crew.length > MAX && (
            <span className="grid size-7 place-items-center rounded-full bg-[#1f1d1b] text-[10px] font-bold text-white" style={{ boxShadow: "0 0 0 2px #fff" }}>
              +{crew.length - MAX}
            </span>
          )}
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label="Trip crew"
            style={{ top: pos.top, right: pos.right }}
            className="glass-strong fixed z-[60] w-[300px] max-w-[calc(100vw-16px)] overflow-hidden rounded-2xl text-ink shadow-2xl"
          >
            <p className="border-b border-line px-4 py-3 text-sm font-semibold">
              Trip crew <span className="font-normal text-ink-faint">({crew.length})</span>
            </p>
            <ul className="max-h-[320px] overflow-y-auto p-1.5">
              {crew.map((m) => (
                <li key={m.email ?? m.name} className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-track/60">
                  <Avatar m={m} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold">{m.name}</span>
                      <span className={cn("shrink-0 rounded-full px-1.5 py-px text-[9.5px] font-bold uppercase tracking-wide", m.owner ? "bg-accent/15 text-accent" : "bg-track text-ink-soft")}>
                        {m.owner ? "Owner" : "Crew"}
                      </span>
                    </span>
                    {m.email && <span className="block truncate text-[11px] text-ink-faint">{m.email}</span>}
                  </span>
                  {m.email && !m.you && (
                    <button type="button" onClick={() => message(m)} aria-label={`Message ${m.name}`} title="Message" className="grid size-8 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-track hover:text-accent">
                      <MessageCircle size={15} />
                    </button>
                  )}
                  {canRemove && !m.owner && m.email && (
                    <button
                      type="button"
                      disabled={busy === m.email}
                      onClick={async () => {
                        setBusy(m.email!);
                        try {
                          await onRemove(m.email!);
                          flash(`${m.name} removed from the trip`);
                        } catch (err) {
                          flash((err as { message?: string })?.message || "Could not remove");
                        }
                        setBusy(null);
                      }}
                      aria-label={`Remove ${m.name} from trip`}
                      title="Remove from trip"
                      className="grid size-8 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-danger/10 hover:text-danger disabled:opacity-60"
                    >
                      {busy === m.email ? <LoaderCircle size={15} className="animate-spin" /> : <UserMinus size={15} />}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}
