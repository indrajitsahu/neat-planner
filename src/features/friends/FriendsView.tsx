"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BellRing, CalendarPlus, Gift, ImagePlus, Mail, MessageCircle, Plus, Search, Send, Trash2, Trophy } from "lucide-react";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { usePlanner } from "@/store";
import type { DmAttachment, TripMember } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, Modal } from "@/components/ui";
import { useTranslation } from "@/i18n";
import { inboxActions, useTravelCloud } from "@/features/travel/cloud";
import { AddFriendForm, Bubble, ComposerButton, clock, dmPreview, friendMember, useContacts } from "@/features/travel/Chat";
import { Avatar } from "@/features/travel/shared";
import { markRead, useNotifState } from "@/features/notifications/notify";
import { EventShare, ReminderShare, compressPhoto } from "./Attachments";
import { Leaderboard } from "./Leaderboard";
import { flash } from "@/components/Flash";
import { openInvite, useShellUI } from "./social";

// Sentinel for the right panel; emails always contain @ so they never collide
const BOARD = "leaderboard";

type Person = TripMember & { email: string; trip?: string };

// Direct friends, anyone who messaged me, and people on my trips
function usePeople() {
  const { contacts, dms } = useContacts();
  const localTrips = usePlanner((s) => s.trips);
  const cloudTrips = useTravelCloud((s) => s.trips);
  const cloudMembers = useTravelCloud((s) => s.members);
  return useMemo(() => {
    const people: Person[] = contacts.map((c) => ({ ...c, email: c.email! }));
    const add = (email: string | undefined, name: string | undefined, trip: string) => {
      if (!email || people.some((p) => p.email === email)) return;
      people.push({ ...friendMember({ email, nickname: name }, people.length), email, trip });
    };
    for (const t of localTrips) for (const m of t.members) add(m.email, m.name, t.title);
    for (const b of cloudTrips) for (const e of cloudMembers[b.trip.id] ?? []) add(e, undefined, b.trip.title);
    const last = (e: string) => dms.findLast((m) => m.friendEmail === e)?.at ?? 0;
    return { people: people.sort((a, b) => last(b.email) - last(a.email)), dms };
  }, [contacts, dms, localTrips, cloudTrips, cloudMembers]);
}

export function FriendsView() {
  const { t } = useTranslation();
  const { people, dms } = usePeople();
  const read = useNotifState().read;
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null); // email of the chat to delete from the list

  const q = query.trim().toLowerCase();
  const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q) || p.email.includes(q));
  const person = people.find((p) => p.email === active);
  const unread = (email: string) => dms.filter((m) => m.friendEmail === email && !m.fromMe && !read.includes(`dm:${m.id}`)).length;

  // Another tab (the trip crew list) asked to open a chat: make sure the person is a contact, then open it
  const chatWith = useShellUI((s) => s.chatWith);
  useEffect(() => {
    if (!chatWith) return;
    const name = useShellUI.getState().chatName;
    useShellUI.setState({ chatWith: null, chatName: undefined });
    if (!people.some((p) => p.email === chatWith)) inboxActions().addFriend({ email: chatWith, nickname: name }).catch(() => undefined);
    setActive(chatWith);
  }, [chatWith]); // eslint-disable-line react-hooks/exhaustive-deps

  const boardAsked = useShellUI((s) => s.board);
  useEffect(() => {
    if (!boardAsked) return;
    useShellUI.setState({ board: false });
    setActive(BOARD);
  }, [boardAsked]);

  // ?view=leaderboard opens the board; otherwise desktop shows a thread and phones start on the list
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("view") === BOARD) {
      url.searchParams.delete("view");
      window.history.replaceState(null, "", url);
      return setActive(BOARD);
    }
    if (!active && people[0] && window.matchMedia("(min-width: 1024px)").matches) setActive(people[0].email);
  }, [active, people]);

  return (
    <div className="space-y-4">
    <div className="grid gap-4 lg:h-[calc(100vh-250px)] lg:min-h-[520px] lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
      <Card className={cn("flex min-h-0 flex-col p-3 sm:p-3", active && "hidden lg:flex")}>
        <div className="flex items-center gap-3 px-1 pb-3">
          <h1 className="text-lg font-semibold tracking-tight">{t("Friends")}</h1>
          <span className="rounded-full bg-track px-2.5 py-0.5 text-xs font-semibold text-ink-soft">{people.length}</span>
          <button
            type="button"
            onClick={() => setActive(BOARD)}
            aria-pressed={active === BOARD}
            className={cn(
              "ml-auto flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition",
              active === BOARD ? "bg-inverse text-on-inverse" : "bg-[#f59e0b]/15 text-[#b45309] hover:bg-[#f59e0b]/25 dark:text-[#fbbf24]",
            )}
          >
            <Trophy size={15} /> {t("Leaderboard")}
          </button>
        </div>
        <div className="mb-2 flex gap-2">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-track px-3">
            <Search size={15} className="shrink-0 text-ink-faint" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search friends")} aria-label="Search friends" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <button type="button" onClick={() => setAdding(true)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-[13px] font-semibold text-white hover:brightness-105">
            <Plus size={15} /> {t("Add friend")}
          </button>
        </div>
        <ul className="-mx-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1">
          {shown.length === 0 && <li className="py-10 text-center text-sm text-ink-faint">{people.length ? t("No matches") : t("No chats yet - add a friend to start messaging")}</li>}
          {shown.map((p) => {
            const last = dms.findLast((m) => m.friendEmail === p.email);
            const n = unread(p.email);
            return (
              <li key={p.email} className="group relative">
                {last && (
                  <button
                    type="button"
                    onClick={() => setDeleting(p.email)}
                    aria-label={`Delete chat with ${p.name}`}
                    className="absolute bottom-2 right-2 z-10 grid size-7 place-items-center rounded-full bg-glass-strong text-ink-faint shadow-sm transition hover:text-danger focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActive(p.email)}
                  className={cn("flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition", active === p.email ? "bg-sky/15 shadow-[inset_-3px_0_0_var(--accent)]" : "hover:bg-track")}
                >
                  <Avatar m={p} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn("truncate text-sm", n ? "font-bold" : "font-semibold")}>{p.name}</span>
                      {last && <span className="shrink-0 text-[10.5px] text-ink-faint">{clock(last.at)}</span>}
                    </span>
                    <span className="block truncate text-[11px] text-ink-faint">{p.trip ? `${p.email} - ${p.trip}` : p.email}</span>
                    <span className="flex items-center gap-1.5">
                      <span className={cn("min-w-0 flex-1 truncate text-xs", n ? "font-medium text-ink" : "text-ink-soft")}>{last ? dmPreview(last) : t("Say hello")}</span>
                      {n > 0 && <span className="size-2 shrink-0 rounded-full bg-danger" aria-label={`${n} unread`} />}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className={cn("flex h-[calc(100dvh-170px)] min-h-[480px] flex-col p-3 sm:p-3 lg:h-auto lg:min-h-0", !active && "hidden lg:flex")}>
        {active === BOARD ? (
          <Leaderboard onBack={() => setActive(null)} />
        ) : person ? (
          <Thread key={person.email} person={person} onBack={() => setActive(null)} />
        ) : (
          <div className="m-auto flex flex-col items-center gap-3 text-center text-sm text-ink-faint">
            <MessageCircle size={32} />
            {t("Pick a friend to start chatting")}
          </div>
        )}
      </Card>

      <ConfirmDelete
        open={!!deleting}
        title="Delete chat?"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await inboxActions().deleteThread(deleting!);
            flash("Chat deleted");
          } catch (err) {
            flash((err as { message?: string })?.message || "Could not delete");
          }
          setDeleting(null);
        }}
      />
      <Modal open={adding} onClose={() => setAdding(false)} title="Add friend">
        <AddFriendForm
          withMessage
          onAdd={async (f, first) => {
            await inboxActions().addFriend(f);
            if (first) await inboxActions().send(f.email, { text: first });
            setAdding(false);
            setQuery("");
            setActive(f.email);
          }}
        />
      </Modal>
    </div>

      {/* Invite banner spans the full planner width under both panels */}
      <div className="glass flex flex-col items-center gap-3 rounded-[28px] px-4 py-3 text-center sm:flex-row sm:rounded-full sm:py-2.5 sm:pl-3 sm:text-left">
        <span className="hidden size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent sm:grid">
          <Gift size={18} />
        </span>
        <p className="min-w-0 flex-1 text-sm text-ink-soft">
          <b className="text-ink">{t("Invite friends to Neat Planner")}</b> - {t("track trips, chat and climb the Friends Leaderboard together")}
        </p>
        <button type="button" onClick={openInvite} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent px-5 text-sm font-semibold text-white shadow-sm hover:brightness-105">
          <Gift size={15} /> {t("Invite Friends")}
        </button>
      </div>
    </div>
  );
}

function Thread({ person, onBack }: { person: Person; onBack: () => void }) {
  const { t } = useTranslation();
  const { dms } = useContacts();
  const read = useNotifState().read;
  const [text, setText] = useState("");
  const [picker, setPicker] = useState<"reminder" | "event" | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<{ kind: "chat" } | { kind: "message"; id: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const thread = dms.filter((m) => m.friendEmail === person.email);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
    const ids = thread.filter((m) => !m.fromMe && !read.includes(`dm:${m.id}`)).map((m) => `dm:${m.id}`);
    if (ids.length) markRead(ids);
  }, [thread.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (body: { text?: string; attachment?: DmAttachment }) => {
    setError("");
    try {
      await inboxActions().send(person.email, body);
      return true;
    } catch (err) {
      const message = (err as { message?: string })?.message || "Could not send";
      setError(message);
      flash(message);
      return false;
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-1 pb-3">
        <button type="button" onClick={onBack} aria-label="Back to friends" className="grid size-9 place-items-center rounded-full hover:bg-track lg:hidden">
          <ArrowLeft size={18} />
        </button>
        <Avatar m={person} size={38} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{person.name}</span>
          <span className="flex items-center gap-1 truncate text-[11px] text-ink-faint">
            <Mail size={11} /> {person.email}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setConfirm({ kind: "chat" })}
          aria-label="Delete chat"
          title="Delete chat"
          className="grid size-9 shrink-0 place-items-center rounded-full text-ink-faint transition hover:bg-danger/10 hover:text-danger"
        >
          <Trash2 size={16} />
        </button>
      </div>
      <ConfirmDelete
        open={!!confirm}
        title={confirm?.kind === "message" ? "Delete message?" : "Delete chat?"}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            if (confirm?.kind === "message") await inboxActions().deleteMessage(confirm.id);
            else await inboxActions().deleteThread(person.email);
            flash(confirm?.kind === "message" ? "Message deleted" : "Chat deleted");
          } catch (err) {
            flash((err as { message?: string })?.message || "Could not delete");
          }
          setConfirm(null);
        }}
      />

      <div className="mt-3 flex min-h-0 flex-1 flex-col rounded-[20px] bg-sky/10 p-2.5">
        <div ref={box} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-1">
          {thread.length === 0 && <p className="m-auto text-center text-xs text-ink-faint">{t("Start a conversation")}</p>}
          {thread.map((m) => (
            <Bubble
              key={m.id}
              m={{ ...m, mine: m.fromMe }}
              color={person.color}
              onDecide={(status) => m.proposal && inboxActions().update(m, { proposal: { ...m.proposal, status } })}
              onAttach={(attachment) => inboxActions().update(m, { attachment })}
              onDelete={() => setConfirm({ kind: "message", id: m.id })}
            />
          ))}
        </div>
        {error && <p className="px-2 pt-1 text-xs text-danger">{error}</p>}
        <form
          className="mt-2 flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const value = text.trim();
            if (!value) return;
            setText("");
            // Put the text back if it could not be sent
            send({ text: value }).then((ok) => !ok && setText((cur) => cur || value));
          }}
        >
          <label title={t("Send a photo")} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-glass-strong text-ink-soft transition hover:text-accent">
            <ImagePlus size={16} />
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              aria-label="Send a photo"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  await send({ attachment: { type: "photo", dataUrl: await compressPhoto(f) } });
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not read that photo");
                }
              }}
            />
          </label>
          <ComposerButton label={t("Share a reminder")} onClick={() => setPicker("reminder")}>
            <BellRing size={16} />
          </ComposerButton>
          <ComposerButton label={t("Share an event")} onClick={() => setPicker("event")}>
            <CalendarPlus size={16} />
          </ComposerButton>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Enter text...")} aria-label="Message" className="h-10 min-w-0 flex-1 rounded-full border border-line bg-glass-strong px-4 text-sm outline-none focus:border-accent" />
          <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-white shadow-sm transition active:scale-95 disabled:opacity-40">
            <Send size={15} />
          </button>
        </form>
      </div>

      <Modal open={picker === "reminder"} onClose={() => setPicker(null)} title={`Share a reminder with ${person.name}`}>
        <ReminderShare
          onSend={(attachment) => {
            send({ attachment });
            setPicker(null);
          }}
        />
      </Modal>
      <Modal open={picker === "event"} onClose={() => setPicker(null)} title={`Share with ${person.name}`}>
        <EventShare
          onSend={(attachment) => {
            send({ attachment });
            setPicker(null);
          }}
        />
      </Modal>
    </>
  );
}
