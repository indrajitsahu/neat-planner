"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BellRing, CalendarPlus, ImagePlus, Mail, MessageCircle, Plus, Search, Send } from "lucide-react";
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

  const q = query.trim().toLowerCase();
  const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q) || p.email.includes(q));
  const person = people.find((p) => p.email === active);
  const unread = (email: string) => dms.filter((m) => m.friendEmail === email && !m.fromMe && !read.includes(`dm:${m.id}`)).length;

  // Desktop always shows a thread; phones start on the list
  useEffect(() => {
    if (!active && people[0] && window.matchMedia("(min-width: 1024px)").matches) setActive(people[0].email);
  }, [active, people]);

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-170px)] lg:min-h-[560px] lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
      <Card className={cn("flex min-h-0 flex-col p-3 sm:p-3", active && "hidden lg:flex")}>
        <div className="flex items-center justify-between gap-2 px-1 pb-3">
          <h1 className="text-lg font-semibold tracking-tight">
            {t("Friends")} <span className="text-sm font-medium text-ink-faint">{people.length}</span>
          </h1>
          <button type="button" onClick={() => setAdding(true)} className="flex h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-white hover:brightness-105">
            <Plus size={15} /> {t("Add friend")}
          </button>
        </div>
        <label className="mb-2 flex h-10 items-center gap-2 rounded-xl border border-line bg-track px-3">
          <Search size={15} className="text-ink-faint" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search friends")} aria-label="Search friends" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </label>
        <ul className="-mx-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1">
          {shown.length === 0 && <li className="py-10 text-center text-sm text-ink-faint">{people.length ? t("No matches") : t("Add a friend to start chatting")}</li>}
          {shown.map((p) => {
            const last = dms.findLast((m) => m.friendEmail === p.email);
            const n = unread(p.email);
            return (
              <li key={p.email}>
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
        {person ? (
          <Thread key={person.email} person={person} onBack={() => setActive(null)} />
        ) : (
          <div className="m-auto flex flex-col items-center gap-3 text-center text-sm text-ink-faint">
            <MessageCircle size={32} />
            {t("Pick a friend to start chatting")}
          </div>
        )}
      </Card>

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
  );
}

function Thread({ person, onBack }: { person: Person; onBack: () => void }) {
  const { t } = useTranslation();
  const { dms } = useContacts();
  const read = useNotifState().read;
  const [text, setText] = useState("");
  const [picker, setPicker] = useState<"reminder" | "event" | null>(null);
  const [error, setError] = useState("");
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send");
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
      </div>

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
            />
          ))}
        </div>
        {error && <p className="px-2 pt-1 text-xs text-danger">{error}</p>}
        <form
          className="mt-2 flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            send({ text: text.trim() });
            setText("");
          }}
        >
          <label title={t("Send a photo")} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-glass-strong text-ink-soft transition hover:text-accent">
            <ImagePlus size={16} />
            <input
              type="file"
              accept="image/*"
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
