"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Crown, LogIn, Medal, RefreshCw, Trophy } from "lucide-react";
import { useSync } from "@/lib/sync";
import { cn } from "@/lib/utils";
import { Segmented } from "@/components/ui";
import { useTranslation } from "@/i18n";
import { sanitizeUrl } from "@/lib/security";
import { Avatar } from "@/features/travel/shared";
import { formatUniversalTime, refreshUsage, refreshUsageNow, useUsageStore, type Ranked } from "@/lib/usage";
import { openSignIn } from "./social";

const COLORS = ["#f59e0b", "#6366f1", "#14b8a6", "#f43f5e", "#84cc16", "#06b6d4"];
const person = (r: Ranked, i: number) => ({ name: r.is_me ? "You" : r.display_name, email: r.email, color: COLORS[i % COLORS.length]! });

function Face({ r, i, size }: { r: Ranked; i: number; size: number }) {
  return r.avatar_url ? (
    <img src={sanitizeUrl(r.avatar_url) || undefined} alt="" referrerPolicy="no-referrer" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <Avatar m={person(r, i)} size={size} />
  );
}

export function Leaderboard({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const user = useSync((s) => s.user);
  const [view, setView] = useState<"Global" | "Friends">("Global");
  const u = useUsageStore();
  const [spinning, setSpinning] = useState(false);
  const rows = view === "Global" ? u.global : u.friends;
  const error = u.error;
  // Lists are cached in the store: refresh quietly in the background, never blank them
  useEffect(() => {
    if (user) refreshUsage();
  }, [user]);
  const refresh = async () => {
    setSpinning(true);
    await refreshUsageNow();
    setSpinning(false);
  };
  // Rows are a database snapshot (no ticking); Refresh saves your time and fetches a new one
  const secs = (r: Ranked) => Number(r.total_seconds);
  const updated = u.updatedAt ? new Date(u.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
  const podium = (rows ?? []).slice(0, 3);
  const rest = (rows ?? []).slice(3);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2.5 border-b border-line px-1 pb-2.5">
        <button type="button" onClick={onBack} aria-label="Back to friends" className="grid size-9 place-items-center rounded-full hover:bg-track lg:hidden">
          <ArrowLeft size={18} />
        </button>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
          <Trophy size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t("Leaderboard")}</span>
          <span className="block truncate text-[11px] text-ink-faint">{t("Ranked by active time in Neat Planner")}</span>
        </span>
        {user && updated && <span className="hidden text-[11px] text-ink-faint sm:inline">Last updated: {updated}</span>}
        {user && (
          <button
            type="button"
            onClick={refresh}
            disabled={spinning}
            aria-label="Refresh leaderboard"
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-track/70 px-3 text-[13px] font-medium text-ink-soft hover:bg-track hover:text-ink disabled:opacity-60"
          >
            <RefreshCw size={15} className={cn(spinning && "animate-spin")} /> <span className="hidden sm:inline">{t("Refresh")}</span>
          </button>
        )}
      </div>

      {!user ? (
        <div className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-accent/15 text-accent">
            <Trophy size={26} />
          </span>
          <p className="font-semibold">{t("Sign in to join the leaderboard")}</p>
          <p className="text-sm text-ink-soft">{t("Your active time is recorded only while you are signed in. Compare it with everyone, or just your friends.")}</p>
          <button type="button" onClick={openSignIn} className="flex h-10 items-center gap-1.5 rounded-full bg-inverse px-4 text-sm font-semibold text-on-inverse">
            <LogIn size={15} /> {t("Sign in")}
          </button>
        </div>
      ) : (
        <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2.5">
          {updated && <p className="-mb-1 text-right text-[10px] text-ink-faint sm:hidden">Last updated: {updated}</p>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.6fr_1fr_1fr]">
            <div className="col-span-2 rounded-2xl bg-sky/10 px-3 py-2 sm:col-span-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{t("Your total time")}</p>
              <p className="font-mono text-base font-semibold tabular-nums sm:text-lg">{u.isHydrated ? formatUniversalTime(u.liveTotalSeconds) : <span aria-label="Loading your time" className="inline-block h-5 w-28 animate-pulse rounded-full bg-track align-middle" />}</p>
            </div>
            <Rank label={t("Global rank")} rank={u.globalRank} of={u.totalUsers} className="bg-accent/10" />
            <Rank label={t("Friends rank")} rank={u.friendsRank} of={u.totalFriends} className="bg-sage/15" />
          </div>
          <Segmented value={view} options={["Global", "Friends"] as const} onChange={setView} />
          {/* Padding keeps the ring of a highlighted podium card inside the scroll area, so nothing is clipped */}
          <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1 pt-1.5">
            {error && <p className="py-8 text-center text-sm text-danger">{error.includes("function") ? t("Run the latest supabase/schema.sql to enable the leaderboard.") : error}</p>}
            {!rows && !error && <p className="py-10 text-center text-sm text-ink-faint">{t("Loading...")}</p>}
            {rows && rows.length === 0 && !error && <p className="py-10 text-center text-sm text-ink-faint">{t(view === "Global" ? "No one on the board yet" : "Add friends to compare your time")}</p>}
            {podium.length > 0 && (
              <div className="mb-2.5 grid grid-cols-3 items-end gap-2">
                {[1, 0, 2].map((idx) => {
                  const r = podium[idx];
                  if (!r) return <span key={idx} />;
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1.5 pb-2 text-center",
                        idx === 0 ? "bg-[#f59e0b]/15 pt-2.5" : "bg-track/60 pt-2",
                        r.is_me && "ring-2 ring-accent",
                      )}
                    >
                      {idx === 0 ? <Crown size={16} className="text-[#f59e0b]" /> : <Medal size={14} className={idx === 1 ? "text-ink-soft" : "text-[#c2410c]"} />}
                      <Face r={r} i={idx} size={idx === 0 ? 44 : 36} />
                      <span className="w-full truncate text-[13px] font-semibold">{r.is_me ? t("You") : r.display_name}</span>
                      {view === "Friends" && r.email && <span className="-mt-1 w-full truncate text-[10px] text-ink-faint">{r.email}</span>}
                      <span className="flex items-center gap-1.5 text-[11px] text-ink-faint">
                        <b className="text-ink">#{r.rank}</b> {formatUniversalTime(secs(r)).split(" ").slice(0, 2).join(" ")}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <ul className="space-y-1">
              {rest.map((r, i) => (
                <li key={`${r.rank}-${i}`} className={cn("flex items-center gap-3 rounded-2xl px-3 py-1.5", r.is_me ? "bg-accent/15 ring-1 ring-accent/50" : "hover:bg-track/60")}>
                  <span className="w-8 shrink-0 text-sm font-bold text-ink-soft">#{r.rank}</span>
                  <Face r={r} i={i + 3} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{r.is_me ? t("You") : r.display_name}</span>
                    {view === "Friends" && r.email && <span className="block truncate text-[11px] text-ink-faint">{r.email}</span>}
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-ink-soft">{formatUniversalTime(secs(r))}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function Rank({ label, rank, of, className }: { label: string; rank: number | null; of: number | null; className: string }) {
  return (
    <div className={cn("rounded-2xl px-3 py-2", className)}>
      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{label}</p>
      <p className="text-base font-semibold tabular-nums sm:text-lg">
        {rank ? `#${rank}` : "..."}
        {of ? <span className="ml-1 text-xs font-medium text-ink-faint">of {of}</span> : null}
      </p>
    </div>
  );
}
