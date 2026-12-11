"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Gift, LogIn, Mail, MessageCircle, UsersRound } from "lucide-react";
import { useSync } from "@/lib/sync";
import { Modal } from "@/components/ui";
import { useTranslation } from "@/i18n";
import { sanitizeUrl } from "@/lib/security";
import { Avatar } from "@/features/travel/shared";
import { openSignIn, rpc, useShellUI, type Referral } from "./social";

const COLORS = ["#14b8a6", "#6366f1", "#f43f5e", "#84cc16", "#f59e0b", "#06b6d4"];

// Mounted once in the app shell; any "Invite friends" button opens it
export function InviteModal() {
  const open = useShellUI((s) => s.invite);
  return (
    <Modal open={open} onClose={() => useShellUI.setState({ invite: false })} title="Invite friends" width="max-w-xl">
      {open && <InviteBody />}
    </Modal>
  );
}

function InviteBody() {
  const { t } = useTranslation();
  const user = useSync((s) => s.user);
  const [code, setCode] = useState<string | null>(null);
  const [list, setList] = useState<Referral[] | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!user) return;
    Promise.all([rpc<string>("get_or_create_my_referral_code"), rpc<Referral[]>("get_my_referrals")])
      .then(([c, l]) => {
        setCode(c);
        setList(l);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your invite link"));
  }, [user]);

  if (!user)
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <span className="grid size-16 place-items-center rounded-3xl bg-accent/15 text-accent">
          <Gift size={28} />
        </span>
        <p className="text-lg font-semibold">{t("Get your personal invite link")}</p>
        <p className="max-w-sm text-sm text-ink-soft">
          {t("Sign in to create your own invite link. Everyone who joins through it shows up here, and you can climb the Friends leaderboard together.")}
        </p>
        <button type="button" onClick={openSignIn} className="mt-1 flex h-11 items-center gap-2 rounded-full bg-inverse px-5 text-sm font-semibold text-on-inverse">
          <LogIn size={16} /> {t("Sign in")}
        </button>
      </div>
    );

  const link = code ? `${window.location.origin}/?ref=${code}` : "";
  const pitch = `Join me on Neat Planner - plan trips, chat and climb the leaderboard together: ${link}`;
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error.includes("function") ? t("Run the latest supabase/schema.sql to enable invites.") : error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-accent/10 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{t("Friends invited")}</p>
          <p className="mt-1 text-3xl font-bold">{list ? list.length : "..."}</p>
        </div>
        <div className="rounded-2xl bg-sky/10 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{t("Your code")}</p>
          <p className="mt-2 inline-block rounded-full bg-inverse px-3 py-1 font-mono text-sm font-semibold tracking-widest text-on-inverse">{code ?? "..."}</p>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold text-ink-soft">{t("Your invite link")}</p>
        <div className="flex items-center gap-1.5 rounded-full border border-line bg-track p-1 pl-4">
          <input readOnly value={link || "..."} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none sm:text-sm" />
          <button type="button" onClick={copy} disabled={!code} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-semibold text-white disabled:opacity-40 sm:text-sm">
            {copied ? <Check size={14} /> : <Copy size={14} />} {t(copied ? "Copied" : "Copy Link")}
          </button>
        </div>
        {copied && <p className="mt-1.5 text-xs font-medium text-sage">{t("Invite link copied!")}</p>}
        <div className="mt-2 flex gap-2">
          <a
            href={code ? `https://wa.me/?text=${encodeURIComponent(pitch)}` : undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-9 items-center gap-1.5 rounded-full bg-[#25d366]/15 px-3.5 text-xs font-semibold text-[#128c4a] dark:text-[#4ade80]"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
          <a
            href={code ? `mailto:?subject=${encodeURIComponent("Join me on Neat Planner")}&body=${encodeURIComponent(pitch)}` : undefined}
            className="flex h-9 items-center gap-1.5 rounded-full bg-track px-3.5 text-xs font-semibold text-ink-soft hover:text-ink"
          >
            <Mail size={14} /> {t("Email")}
          </a>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold text-ink-soft">{t("Joined through your link")}</p>
        <ul className="max-h-64 space-y-1 overflow-y-auto rounded-2xl border border-line p-1.5">
          {list?.length === 0 && (
            <li className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-ink-faint">
              <UsersRound size={24} />
              {t("No one yet. Share your link and your friends will appear here.")}
            </li>
          )}
          {!list && !error && <li className="py-8 text-center text-sm text-ink-faint">{t("Loading...")}</li>}
          {list?.map((r, i) => (
            <li key={r.referred_email} className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-track/60">
              {r.avatar_url ? (
                <img src={sanitizeUrl(r.avatar_url) || undefined} alt="" referrerPolicy="no-referrer" className="size-9 shrink-0 rounded-full object-cover" />
              ) : (
                <Avatar m={{ name: r.referred_name, color: COLORS[i % COLORS.length]! }} size={36} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{r.referred_name}</span>
                <span className="block truncate text-[11px] text-ink-faint">{r.referred_email}</span>
              </span>
              <span className="shrink-0 text-[11px] text-ink-faint">{joinedLabel(r.created_at ?? r.joined_at ?? r.createdAt)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// "Joined today" or e.g. "Dec 12, 2026"; anything unparseable reads "Recently", never "Invalid Date"
function joinedLabel(value?: string) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "Recently";
  if (d.toDateString() === new Date().toDateString()) return "Joined today";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
