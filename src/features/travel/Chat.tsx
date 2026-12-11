"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarPlus, CheckCheck, Mail, MessagesSquare, Plus, Send, Trash2, UserPlus } from "lucide-react";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { formatTime, fmt, todayISO } from "@/lib/date";
import type { DirectMessage, DmAttachment, ISODate, TravelFriend, TripMember, TripMessage, TripProposal } from "@/lib/types";
import { cn, uid } from "@/lib/utils";
import { Card, Field, Modal, PrimaryButton, inputCls } from "@/components/ui";
import { usePlanner } from "@/store";
import { useSync } from "@/lib/sync";
import { useTranslation } from "@/i18n";
import { Cover } from "./Cover";
import { inboxActions, shareTrip, tripActions, useTravelCloud, type TripBundle, addToCrew } from "./cloud";
import { Avatar, CoverPicker } from "./shared";
import { AttachmentCard } from "@/features/friends/Attachments";

export const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const FRIEND_COLORS = ["#14b8a6", "#6366f1", "#f43f5e", "#84cc16", "#f59e0b", "#06b6d4"];
export const friendMember = (f: TravelFriend, i: number): TripMember => ({ name: f.nickname || f.email.split("@")[0]!, email: f.email, color: FRIEND_COLORS[i % FRIEND_COLORS.length]! });

type Thread = { kind: "trip"; focus: string | null } | { kind: "dm"; email: string };
export type Msg = { id: string; mine: boolean; authorName: string; text?: string; proposal?: TripProposal; attachment?: DmAttachment; at: number };

export function dmPreview(m: Pick<DirectMessage, "text" | "proposal" | "attachment">) {
  const a = m.attachment;
  if (a?.type === "photo") return "Photo";
  if (a?.type === "reminder") return `Reminder: ${a.title}`;
  if (a) return `${a.type === "event" ? "Event" : "Proposed"}: ${a.title}`;
  return m.proposal ? `Proposed ${m.proposal.title}` : (m.text ?? "");
}

// Friends I added plus anyone who wrote to me, so a new message always has a contact to open
export function useContacts() {
  const signedIn = useSync((s) => !!s.user);
  const localFriends = usePlanner((s) => s.travelFriends);
  const localDms = usePlanner((s) => s.directMessages);
  const cloudFriends = useTravelCloud((s) => s.friends);
  const cloudDms = useTravelCloud((s) => s.dms);
  const friends = signedIn ? cloudFriends : localFriends;
  const dms = signedIn ? cloudDms : localDms;
  const all = [...friends];
  for (const m of dms) if (!all.some((f) => f.email === m.friendEmail)) all.push({ email: m.friendEmail, nickname: m.fromMe ? undefined : m.authorName });
  return { contacts: all.map(friendMember), dms };
}

export function CrewChat({
  bundle,
  members,
  messages,
  invited,
  onToast,
  onShared,
}: {
  bundle: TripBundle;
  members: TripMember[];
  messages: TripMessage[];
  invited: string[];
  onToast: (text: string) => void;
  onShared: (id: string) => void;
}) {
  const { t } = useTranslation();
  const user = useSync((s) => s.user);
  const act = tripActions(bundle);
  const { contacts, dms } = useContacts();
  const [text, setText] = useState("");
  const [thread, setThread] = useState<Thread>({ kind: "trip", focus: null });
  const [modal, setModal] = useState<"share" | "propose" | "friend" | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "chat" } | { kind: "message"; id: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const dm = thread.kind === "dm" ? contacts.find((c) => c.email === thread.email) : undefined;

  const mineTrip = (m: TripMessage) => (bundle.cloud ? m.authorId === user?.id : m.authorId === "me");
  const shown: Msg[] =
    thread.kind === "dm"
      ? dms.filter((m) => m.friendEmail === thread.email).map((m) => ({ ...m, mine: m.fromMe }))
      : (thread.focus ? messages.filter((m) => m.authorName === thread.focus || mineTrip(m)) : messages).map((m) => ({ ...m, mine: mineTrip(m) }));
  const colorOf = (name: string) => [...members, ...contacts].find((x) => x.name === name)?.color ?? "var(--sky)";

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
  }, [shown.length, thread]);

  const send = async (body: { text?: string; proposal?: TripProposal }) => {
    try {
      if (thread.kind === "dm") {
        await inboxActions().send(thread.email, body);
        // Messaging someone from this trip's chat puts them on the crew, so the trip shows in their Travel tab
        const owner = !bundle.cloud || bundle.trip.ownerId === user?.id;
        if (user && owner && !invited.includes(thread.email)) {
          const id = await addToCrew(bundle, thread.email, dm?.name);
          onToast(`${dm?.name ?? thread.email} added to ${bundle.trip.title}`);
          if (id !== bundle.trip.id) onShared(id);
        }
      } else await act.send(body);
    } catch (err) {
      console.error("Send failed", err);
      onToast((err as { message?: string })?.message || "Could not send");
    }
  };

  const decide = async (m: Msg, status: TripProposal["status"]) => {
    if (!m.proposal) return;
    const proposal = { ...m.proposal, status };
    if (thread.kind === "dm") await inboxActions().update(dms.find((x) => x.id === m.id)!, { proposal });
    else await act.updateMessage(messages.find((x) => x.id === m.id)!, { proposal });
    if (status === "accepted") {
      const { status: _s, ...plan } = m.proposal;
      await act.savePlan({ id: uid(), tripId: bundle.trip.id, ...plan });
      onToast(`"${m.proposal.title}" added to ${bundle.trip.title}`);
    }
  };

  const lastTrip = (name: string) => [...messages].reverse().find((m) => m.authorName === name);
  const lastDm = (email: string) => [...dms].reverse().find((m) => m.friendEmail === email);
  const lastGroup = messages.at(-1);

  return (
    <Card className="flex h-[560px] shrink-0 flex-col p-3 sm:p-3 lg:h-[520px]">
      <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,176px)_minmax(0,1fr)] md:grid-rows-1">
        {/* Contacts: a row on phones, a scrolling list beside the thread on wider screens */}
        <div className="no-scrollbar -mx-1 flex min-h-0 gap-1 overflow-x-auto px-1 md:mx-0 md:flex-col md:overflow-y-auto md:px-0">
          <SectionLabel>{t("Trip crew")}</SectionLabel>
          <Contact
            active={thread.kind === "trip" && !thread.focus}
            onClick={() => setThread({ kind: "trip", focus: null })}
            avatar={
              <span className="block size-[34px] shrink-0 overflow-hidden rounded-full">
                <Cover value={bundle.trip.cover} />
              </span>
            }
            name={t("Group chat")}
            time={lastGroup?.at}
            preview={lastGroup ? (lastGroup.proposal ? t("Proposed an activity") : lastGroup.text) : t("Say hello")}
          />
          {members.map((m) => {
            const last = lastTrip(m.name);
            return (
              <Contact
                key={m.name + m.email}
                active={thread.kind === "trip" && thread.focus === m.name}
                onClick={() => setThread({ kind: "trip", focus: m.name })}
                avatar={<Avatar m={m} size={34} />}
                name={m.name}
                time={last?.at}
                online={!!last && Date.now() - last.at < 3600_000}
                preview={m.email && !last ? t("Invited") : last ? (last.proposal ? t("Proposed an activity") : last.text) : t("On this trip")}
                badge={messages.filter((x) => x.authorName === m.name && x.proposal?.status === "pending").length}
              />
            );
          })}

          <SectionLabel className="pt-3">{t("Friends")}</SectionLabel>
          {contacts.map((c) => {
            const last = lastDm(c.email!);
            return (
              <Contact
                key={c.email}
                active={thread.kind === "dm" && thread.email === c.email}
                onClick={() => setThread({ kind: "dm", email: c.email! })}
                avatar={<Avatar m={c} size={34} />}
                name={c.name}
                time={last?.at}
                online={!!last && !last.fromMe && Date.now() - last.at < 3600_000}
                preview={last ? dmPreview(last) : c.email}
                badge={dms.filter((x) => x.friendEmail === c.email && !x.fromMe && x.proposal?.status === "pending").length}
              />
            );
          })}
          <button
            type="button"
            onClick={() => setModal("friend")}
            className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-dashed border-accent/50 p-2 text-left text-accent transition hover:bg-accent/10 md:mt-1"
          >
            <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-accent/15">
              <Plus size={15} />
            </span>
            <span className="pr-1 text-[13px] font-semibold">{t("Add friend")}</span>
          </button>
        </div>

        <div className="flex min-h-0 min-w-0 flex-col rounded-[20px] bg-sky/10 p-2.5 md:border-l-2 md:border-accent/60">
          <p className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] font-semibold text-ink-soft">
            {dm ? <Mail size={11} className="shrink-0" /> : <MessagesSquare size={11} className="shrink-0" />}
            <span className="min-w-0 flex-1 truncate">{dm ? `${dm.name} - ${dm.email}` : thread.kind === "trip" && thread.focus ? `${thread.focus} - ${bundle.trip.title}` : bundle.trip.title}</span>
            <button
              type="button"
              onClick={() => setConfirm({ kind: "chat" })}
              aria-label={dm ? "Delete chat" : "Delete group chat"}
              title={dm ? "Delete chat" : "Delete group chat"}
              className="-my-1 grid size-7 shrink-0 place-items-center rounded-full text-ink-faint transition hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 size={14} />
            </button>
          </p>
          <div ref={box} className="no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1">
            {shown.length === 0 && <p className="m-auto text-center text-xs text-ink-faint">{dm ? t("Start a conversation") : t("Say hello to your travel crew")}</p>}
            {shown.map((m) => (
              <Bubble
                key={m.id}
                m={m}
                color={colorOf(m.authorName)}
                onDecide={(s) => decide(m, s)}
                onAttach={(attachment) => inboxActions().update(dms.find((x) => x.id === m.id)!, { attachment })}
                onDelete={thread.kind === "dm" ? () => setConfirm({ kind: "message", id: m.id }) : undefined}
              />
            ))}
          </div>

          <form
            className="mt-2 flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              send({ text: text.trim() });
              setText("");
            }}
          >
            <ComposerButton label={dm ? t("Share trip with friend") : t("Share trip")} onClick={() => setModal("share")}>
              <UserPlus size={16} />
            </ComposerButton>
            <ComposerButton label={t("Propose activity")} onClick={() => setModal("propose")}>
              <CalendarPlus size={16} />
            </ComposerButton>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Enter text...")} aria-label="Message" className={cn(inputCls, "min-w-0 rounded-full")} />
            <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-white shadow-sm transition active:scale-95 disabled:opacity-40">
              <Send size={15} />
            </button>
          </form>
        </div>
      </div>

      <ShareModal
        open={modal === "share"}
        bundle={bundle}
        invited={invited}
        initialEmail={dm?.email}
        onClose={() => setModal(null)}
        onDone={async (id, email) => {
          onShared(id);
          onToast(`Invited ${email}`);
          if (dm?.email) await inboxActions().send(dm.email, { text: `I shared "${bundle.trip.title}" with you - open your Travel tab to join` });
        }}
      />
      <Modal open={modal === "propose"} onClose={() => setModal(null)} title={dm ? `Propose to ${dm.name}` : "Propose activity"}>
        <ProposeForm
          start={bundle.trip.start >= todayISO() ? bundle.trip.start : todayISO()}
          onSend={async (proposal) => {
            await send({ proposal });
            setModal(null);
          }}
        />
      </Modal>
      <ConfirmDelete
        open={!!confirm}
        title={confirm?.kind === "message" ? "Delete message?" : "Delete chat?"}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            if (confirm?.kind === "message") await inboxActions().deleteMessage(confirm.id);
            else if (dm) await inboxActions().deleteThread(dm.email!);
            else await act.deleteChat();
            onToast(confirm?.kind === "message" ? "Message deleted" : "Chat deleted");
          } catch (err) {
            onToast((err as { message?: string })?.message || "Could not delete");
          }
          setConfirm(null);
        }}
      />
      <Modal open={modal === "friend"} onClose={() => setModal(null)} title="Add friend">
        <AddFriendForm
          onAdd={async (f) => {
            await inboxActions().addFriend(f);
            setModal(null);
            setThread({ kind: "dm", email: f.email });
            onToast(`${f.nickname || f.email} added`);
          }}
        />
      </Modal>
    </Card>
  );
}

function SectionLabel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("hidden shrink-0 px-2 pb-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-ink-faint md:block", className)}>{children}</span>;
}

export function ComposerButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid size-10 shrink-0 place-items-center rounded-full bg-glass-strong text-ink-soft transition hover:text-accent">
      {children}
    </button>
  );
}

function Contact({
  active,
  onClick,
  avatar,
  name,
  time,
  preview,
  online,
  badge = 0,
}: {
  active: boolean;
  onClick: () => void;
  avatar: React.ReactNode;
  name: string;
  time?: number;
  preview?: string;
  online?: boolean;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("flex shrink-0 items-center gap-2.5 rounded-2xl p-2 text-left transition", active ? "bg-sky/15 shadow-[inset_-3px_0_0_var(--accent)]" : "hover:bg-track")}
    >
      <span className="relative shrink-0">
        {avatar}
        {badge > 0 && <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-accent text-[9px] font-bold text-white md:hidden">{badge}</span>}
      </span>
      <span className="hidden min-w-0 flex-1 md:block">
        <span className="flex items-baseline justify-between gap-1">
          <span className="truncate text-[13px] font-semibold">{name}</span>
          {time && <span className="shrink-0 text-[10px] text-ink-faint">{clock(time)}</span>}
        </span>
        <span className="flex items-center gap-1">
          <span className={cn("size-1.5 shrink-0 rounded-full", online ? "bg-sage" : "bg-ink-faint/40")} />
          <span className="min-w-0 flex-1 truncate text-[11px] text-ink-faint">{preview}</span>
          {badge > 0 && <span className="grid size-4 shrink-0 place-items-center rounded-full bg-accent text-[9px] font-bold text-white">{badge}</span>}
        </span>
      </span>
      <span className="max-w-20 truncate pr-1 text-xs font-medium md:hidden">{name}</span>
    </button>
  );
}

export function Bubble({
  m,
  color,
  onDecide,
  onAttach,
  onDelete,
}: {
  m: Msg;
  color: string;
  onDecide: (s: TripProposal["status"]) => void;
  onAttach: (a: DmAttachment) => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("group flex max-w-[88%] flex-col gap-0.5", m.mine ? "items-end self-end" : "items-start self-start")}>
      {!m.mine && (
        <span className="px-2 text-[10px] font-semibold" style={{ color }}>
          {m.authorName}
        </span>
      )}
      {m.attachment ? (
        <AttachmentCard a={m.attachment} mine={m.mine} onPatch={onAttach} />
      ) : m.proposal ? (
        <div className="w-56 max-w-full overflow-hidden rounded-2xl border border-line bg-glass-strong shadow-sm">
          <div className="flex gap-2.5 p-2.5">
            <span className="h-12 w-14 shrink-0 overflow-hidden rounded-xl">
              <Cover value={m.proposal.cover} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold">{m.proposal.title}</span>
              <span className="block text-[11px] text-ink-soft">
                {fmt(m.proposal.date, { day: "numeric", month: "short" })}
                {m.proposal.time && ` - ${formatTime(m.proposal.time)}`}
              </span>
            </span>
          </div>
          {m.proposal.status === "pending" && !m.mine ? (
            <div className="flex gap-1.5 px-2.5 pb-2.5">
              <button type="button" onClick={() => onDecide("rejected")} className="h-8 flex-1 rounded-full border border-accent text-xs font-semibold text-accent hover:bg-accent/10">
                {t("Reject")}
              </button>
              <button type="button" onClick={() => onDecide("accepted")} className="h-8 flex-1 rounded-full bg-accent text-xs font-semibold text-white hover:brightness-105">
                {t("Accept")}
              </button>
            </div>
          ) : (
            <p className={cn("px-2.5 pb-2.5 text-[11px] font-semibold", m.proposal.status === "accepted" ? "text-sage" : "text-ink-faint")}>
              {m.proposal.status === "pending" ? t("Waiting for a reply") : m.proposal.status === "accepted" ? `${t("Accepted")} - ${t("added to the schedule")}` : t("Declined")}
            </p>
          )}
        </div>
      ) : (
        <p className={cn("rounded-2xl px-3 py-2 text-[13px] leading-snug", m.mine ? "rounded-br-md bg-accent/15" : "rounded-bl-md bg-glass-strong")}>{m.text}</p>
      )}
      <span className="flex items-center gap-1 px-2 text-[10px] text-ink-faint">
        {m.mine && <CheckCheck size={11} className="text-accent" />}
        {clock(m.at)}
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            aria-label="Delete message"
            className="ml-0.5 grid size-5 place-items-center rounded-full text-ink-faint transition hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            <Trash2 size={11} />
          </button>
        )}
      </span>
    </div>
  );
}

function ProposeForm({ start, onSend }: { start: ISODate; onSend: (p: TripProposal) => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(start);
  const [time, setTime] = useState("");
  const [cover, setCover] = useState("forest");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onSend({ title: title.trim(), date, time: time || undefined, cover, status: "pending" });
      }}
    >
      <Field label="Activity">
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Sunset at the lake")} className={inputCls} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Time">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} />
        </Field>
      </div>
      <Field label="Cover">
        <CoverPicker value={cover} onChange={setCover} />
      </Field>
      <PrimaryButton type="submit" disabled={!title.trim()}>
        {t("Send proposal")}
      </PrimaryButton>
    </form>
  );
}

export function AddFriendForm({ onAdd, withMessage }: { onAdd: (f: TravelFriend, first?: string) => Promise<void>; withMessage?: boolean }) {
  const { t } = useTranslation();
  const signedIn = useSync((s) => !!s.user);
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [first, setFirst] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        setError("");
        try {
          const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          await onAdd({ email: email.trim().toLowerCase(), nickname: nickname.trim() || undefined }, submitter?.value || first.trim() || undefined);
        } catch (err) {
          console.error("Add friend failed", err);
          setError((err as { message?: string })?.message || t("Could not add friend"));
        }
        setBusy(false);
      }}
    >
      <p className="text-sm text-ink-soft">
        {signedIn
          ? t("Messages you send land in their Travel inbox when they sign in with this email.")
          : t("You are not signed in, so this friend and your messages stay on this device. Sign in to message them for real.")}
      </p>
      <Field label="Email">
        <input type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="friend@example.com" className={inputCls} />
      </Field>
      <Field label="Nickname (optional)">
        <input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Aarav" className={inputCls} />
      </Field>
      {withMessage && (
        <Field label="First message (optional)">
          <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder={t("Say hi...")} className={inputCls} />
        </Field>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        {withMessage && (
          <button type="submit" name="first" value="Hi! 👋" disabled={!valid || busy} className="h-11 shrink-0 rounded-xl bg-track px-4 text-sm font-semibold text-ink-soft hover:text-ink disabled:opacity-40">
            {t("Send \"Hi! 👋\"")}
          </button>
        )}
        <PrimaryButton type="submit" disabled={!valid || busy}>
          {t("Add friend")}
        </PrimaryButton>
      </div>
    </form>
  );
}

function ShareModal({
  open,
  bundle,
  invited,
  initialEmail,
  onClose,
  onDone,
}: {
  open: boolean;
  bundle: TripBundle;
  invited: string[];
  initialEmail?: string;
  onClose: () => void;
  onDone: (id: string, email: string) => void;
}) {
  const { t } = useTranslation();
  const user = useSync((s) => s.user);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  useEffect(() => {
    if (open) setEmail(initialEmail ?? "");
  }, [open, initialEmail]);

  return (
    <Modal open={open} onClose={onClose} title="Share trip">
      {!user ? (
        <div className="space-y-3 text-sm">
          <div className="grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent">
            <UserPlus size={22} />
          </div>
          <p className="font-semibold">{t("Sign in to travel together")}</p>
          <p className="text-ink-soft">
            {t("Shared trips live in your account. Sign in with the account button at the top right, then invite friends by email. When they sign in with that email, the trip shows up in their Travel tab and edits sync for everyone.")}
          </p>
          <PrimaryButton type="button" onClick={onClose}>
            Got it
          </PrimaryButton>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!valid) return;
            setBusy(true);
            setError("");
            try {
              const id = await shareTrip(bundle, email);
              onDone(id, email.trim());
              setEmail("");
              onClose();
            } catch (err) {
              console.error("Share failed", err);
              setError((err as { message?: string })?.message || t("Could not share"));
            }
            setBusy(false);
          }}
        >
          <p className="text-sm text-ink-soft">
            {t("Invite by email. They will see")} <b className="text-ink">{bundle.trip.title}</b> {t("after signing in with that address.")}
          </p>
          <div className="flex gap-2">
            <input type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="friend@example.com" aria-label="Email" className={inputCls} />
            <button type="submit" disabled={!valid || busy} className="h-10 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-white disabled:opacity-40">
              {busy ? "..." : t("Invite")}
            </button>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
          {invited.length > 0 && (
            <ul className="space-y-1 border-t border-line pt-3">
              {invited.map((e) => (
                <li key={e} className="flex items-center gap-2 text-xs text-ink-soft">
                  <Mail size={12} /> {e}
                </li>
              ))}
            </ul>
          )}
        </form>
      )}
    </Modal>
  );
}
