"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Compass, Gift, LifeBuoy, Search, ShieldCheck, Trophy, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui";
import { useTranslation } from "@/i18n";
import { TAB_ICONS } from "@/components/shell/TopNav";

type Guide = { id: string; cat: string; title: string; href?: string; icon: LucideIcon; points: string[]; keywords?: string };

const GUIDES: Guide[] = [
  {
    id: "navigation",
    cat: "Basics",
    title: "Navigation & customization",
    icon: Compass,
    keywords: "navbar tabs arrows launcher 9-dot rearrange reorder order dock mobile welcome confetti tour",
    points: [
      "New here? A welcome card opens on your first visit with a quick tour of every section. Press the Welcome button beside the logo (just the party popper on phones) to see it again, with confetti.",
      "The header has two rows. Row 1 holds the logo and one pill with currency, language, light/dark, notifications, sync status and your account. It slides away as you scroll down and returns when you scroll up; the tab row stays pinned.",
      "Row 2 is the tab bar. The < and > arrows scroll it when tabs don't fit; they dim at either end.",
      "The 9-dot button at the far left opens All sections, a grid of every tab, with shortcuts to Friends > Leaderboard and Help at the bottom. Press Edit in its header to reorder tiles right there: drag a tile, or use its small arrows. Reset and Done sit in the header while editing.",
      "The round sliders button at the far right opens Rearrange tabs: drag rows by the grip or use the up/down arrows. Reset default restores the original order.",
      "Your order is saved to your account and applies everywhere at once: the tab bar, the 9-dot grid and the phone dock.",
      "On phones a floating dock shows your first four tabs; More opens the rest, plus Rearrange tabs.",
    ],
  },
  {
    id: "notifications",
    cat: "Basics",
    title: "Notification center",
    icon: Bell,
    keywords: "bell alerts toast unread snooze dismiss mark read desktop notifications bills trips messages",
    points: [
      "The bell in the header shows a red dot when something is unread. Open it to see everything in one list.",
      "It gathers reminders, messages from friends, trip proposals, trips starting within 2 days, calendar events and tasks due today or tomorrow, today's workouts, bills due within 2 days, and grocery lists with items left to buy.",
      "Filter by All, Unread, Reminders, Messages, Trips, Schedule or Bills; use the < > arrows beside the filters to scroll them. Mark all read and Clear work on what you see.",
      "Each item can be opened (jumps to its tab), marked done where that makes sense, snoozed or dismissed.",
      "New alerts pop up as toasts at the bottom right on desktop and as a banner at the top on phones, with Mark done, Snooze 10m and Open.",
      "Turn on desktop notifications in the Reminders card to get system alerts when a reminder fires. Read and dismissed items sync with your account.",
    ],
  },
  {
    id: "account",
    cat: "Basics",
    title: "Account, sync & data",
    icon: UserRound,
    keywords: "sign in login supabase sync offline guest view mode danger zone delete export theme language currency timer time inactive idle auto logout",
    points: [
      "Use the planner as a guest (saved on this device) or sign in to sync everything to your account. The sync badge shows saving, synced or offline.",
      "Account settings include view modes and a Danger zone for clearing data.",
      "Your Profile shows your live time on Neat Planner under your name. It's the same timer the Leaderboard shows, and it picks up from your saved lifetime total each time you sign in. Below it is your profile ID, the same code as your invite link.",
      "After 6 minutes with no mouse, keyboard, touch or scroll activity, the timer pauses and a banner counts down 60 seconds. Press Stay logged in (or just move) to continue; otherwise you're signed out at 7 minutes, with your time saved first.",
      "Light/dark mode and your theme are kept across sign in and sign out. Pick a theme from the footer.",
      "Switch language (11 languages) and currency (INR / USD with a live rate) from the header pill.",
    ],
  },
  {
    id: "today",
    cat: "Tabs",
    title: "Today",
    href: "/today",
    icon: TAB_ICONS.today!,
    keywords: "bento grid drag cards layout greeting reminders nutrition trackers schedule",
    points: [
      "A greeting, your day's progress ring and a week strip sit on top.",
      "Below is a free-placement bento grid: Work, Fitness, Self-care, Nutrition, Trackers, Schedule, Coming up and Reminders.",
      "Drag a card by its handle anywhere on the grid; cards you drop onto move down to make room. Reset layout puts everything back.",
      "On phones the cards stack in one column.",
    ],
  },
  {
    id: "work",
    cat: "Tabs",
    title: "Work",
    href: "/work",
    icon: TAB_ICONS.work!,
    keywords: "tasks to do star delete steps note repeat files carry over settings gear",
    points: [
      "Add tasks with an optional time; unfinished tasks carry over.",
      "Open a task for details: steps, a note, due date, repeat, files and a reminder.",
      "Hover a task to star or delete it. Task settings (gear) controls whether deleting asks for confirmation.",
      "Next 7 days shows what's coming.",
    ],
  },
  {
    id: "calendar",
    cat: "Tabs",
    title: "Calendar",
    href: "/calendar",
    icon: TAB_ICONS.calendar!,
    keywords: "events month highlights reminder",
    points: ["Add events with an optional time and note, see the month's highlights, and set reminders.", "Events shared by friends can be added here with one tap."],
  },
  {
    id: "notebook",
    cat: "Tabs",
    title: "Notebook & Vision board",
    href: "/notebook",
    icon: TAB_ICONS.notebook!,
    keywords: "pages rename delete remind menu images draw pencil marker vision board stickers tape",
    points: [
      "Write rich pages: headings, lists, colours, highlights, images and freehand drawing with pencil, marker and eraser.",
      "Paste or insert images, then move, resize and rotate them on the page.",
      "In the Pages list, hover or tap a page's ... button for a small menu to its right: Remind me, Rename and Delete page.",
      "Vision board is a free canvas with photos, notes, stickers, tape and text; it supports undo/redo, layers and download.",
    ],
  },
  {
    id: "money",
    cat: "Tabs",
    title: "Money",
    href: "/money",
    icon: TAB_ICONS.money!,
    keywords: "income spending bills excel import export template csv xlsx",
    points: [
      "Track income, spending by category, and monthly bills with due days.",
      "Bills due within 2 days appear in notifications; mark them paid from the toast.",
      "Import from Excel or CSV (download the demo template first) and export your data.",
    ],
  },
  {
    id: "groceries",
    cat: "Tabs",
    title: "Groceries",
    href: "/groceries",
    icon: TAB_ICONS.groceries!,
    keywords: "shopping lists items quantity",
    points: ["Make dated grocery lists and tick items off as you shop.", "Lists for today or tomorrow with items left show up in notifications."],
  },
  {
    id: "self-care",
    cat: "Tabs",
    title: "Self-care",
    href: "/self-care",
    icon: TAB_ICONS["self-care"]!,
    keywords: "routine products mood sections",
    points: ["Build routines in sections with products and steps, and log your mood."],
  },
  {
    id: "fitness",
    cat: "Tabs",
    title: "Fitness & nutrition",
    href: "/fitness",
    icon: TAB_ICONS.fitness!,
    keywords: "workouts types weekly goal steps calories protein",
    points: ["Log workouts by type with a weekly goal and track steps.", "Today's workouts appear in notifications.", "The Nutrition card on Today tracks calories and protein against your goals."],
  },
  {
    id: "rules",
    cat: "Tabs",
    title: "Rules",
    href: "/rules",
    icon: TAB_ICONS.rules!,
    keywords: "personal rules categories pause",
    points: ["Write personal rules in categories, add why they matter, and pause the ones you're not following right now."],
  },
  {
    id: "travel",
    cat: "Tabs",
    title: "Travel",
    href: "/travel",
    icon: TAB_ICONS.travel!,
    keywords: "trips map schedule hand pan week month year list 1h 6h 12h crew chat share propose",
    points: [
      "Two panels: the trip hero and map with the upcoming schedule on the left; a greeting with a quick prompt, then crew chat, on the right.",
      "The schedule has Week, Month, Year and List views with 1h, 6h or 12h rows. Use the hand tool to drag-pan around.",
      "Share a trip with friends by email; edits sync for everyone. Propose activities that others accept or reject.",
    ],
  },
  {
    id: "friends",
    cat: "Tabs",
    title: "Friends",
    href: "/friends",
    icon: TAB_ICONS.friends!,
    keywords: "chat messages add friend email first message photo image reminder event proposal share realtime inbox",
    points: [
      "One list of everyone: friends you added, people who messaged you, and people on your trips. Search, see last messages, and spot unread ones by the red dot.",
      "The list takes 30% of the width and the chat 70%. On phones you switch between the list and a chat with the back button.",
      "+ Add friend takes an email, an optional nickname and an optional first message, or a one-tap Hi. Their chat opens right away, and if they have an account they join your Friends Leaderboard at once.",
      "If a friend can't be added, the exact reason is shown (for example an invalid email, or trying to add yourself). Adding someone already on your list just updates their nickname.",
      "Send photos (images only, no video); they're shrunk before sending and open full-size on tap.",
      "Share a reminder: your friend can save it to their reminders in one tap.",
      "Share a calendar event or propose an activity with date, time, place and cover; your friend can add it to their calendar or decline.",
      "When signed in, messages arrive live and also show in notifications. Friends added here are the same friends you see in Travel.",
    ],
  },
];

GUIDES.push(
  {
    id: "leaderboard",
    cat: "Tabs",
    title: "Leaderboard",
    href: "/friends?view=leaderboard",
    icon: Trophy,
    keywords: "leaderboard ranking rank top 100 global friends active time podium timer refresh",
    points: [
      "Open it from the Leaderboard button beside the Friends title (or from the 9-dot grid). It replaces the chat panel; pick any friend to go back to chatting. On phones it opens full screen with a back button.",
      "Ranks are by active time: one universal timer counts while you're signed in, the tab is visible and you're active. It's saved every 30 seconds, when you leave the tab and before you sign out, and it always picks up from your saved lifetime total.",
      "The top shows your live total time (seconds up to years, e.g. 2h 30m 05s), your Global rank and your Friends rank side by side. Refresh saves your latest seconds, then reloads both lists.",
      "Global shows the top 100 registered accounts with a podium for the top three, by name only. Brand-new accounts appear too, at 0s.",
      "Friends ranks you against friends you've added and anyone you've messaged who has an account, with each person's email under their name. Your row is highlighted and ticks live. Switching between Global and Friends never resets your time.",
      "After 7 minutes of inactivity you're signed out automatically, so idle time can't climb the board.",
      "Guests see a sign-in prompt; time is only counted for signed-in accounts.",
    ],
  },
  {
    id: "invite",
    cat: "Basics",
    title: "Invite friends",
    icon: Gift,
    keywords: "invite referral refer link code share whatsapp email joined",
    points: [
      "Open Invite friends from the banner under the Friends tab, from your Profile (below desktop notifications), or from Invite in the footer.",
      "Signed in, you get a personal link with your code. Copy it in one tap or share it on WhatsApp or by email.",
      "When someone opens your link, the code is remembered for 7 days, even through Google sign-in. When they create an account, they count as invited by you.",
      "The modal shows how many friends joined and lists each one with their name, email and join date.",
      "You can't claim your own link, and each new account can only be claimed once.",
    ],
  },
  {
    id: "security",
    cat: "Basics",
    title: "Security & privacy",
    icon: ShieldCheck,
    keywords: "security privacy tab lock another tab single tab rls isolation encryption upload file safe inactivity logout",
    points: [
      "Only one Neat Planner tab can be active per browser. A second tab shows a lock screen; press Use Neat Planner here to move there, and the other tab saves its work and locks. Other browsers and private windows are separate.",
      "Signing in, out or switching account in one tab updates the others, so one account's data never writes over another's.",
      "Your data is stored in your Supabase account behind row-level security: each row can only be read or written by its owner, over encrypted HTTPS.",
      "Uploads are checked first. Images must be PNG, JPEG, WebP or GIF and are re-encoded, which removes hidden metadata. Task attachments accept PDF, images, TXT, CSV, XLSX and DOCX up to 2 MB. SVG, HTML and scripts are always refused.",
      "Signed-in sessions end after 7 minutes of inactivity, after a 60-second warning.",
    ],
  },
);

const CATS = ["All", "Basics", "Tabs"] as const;

export function HelpView() {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<(typeof CATS)[number]>("All");
  const q = query.trim().toLowerCase();
  const shown = GUIDES.filter((g) => (cat === "All" || g.cat === cat) && (!q || [g.title, g.keywords, ...g.points].join(" ").toLowerCase().includes(q)));

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent">
          <LifeBuoy size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight">{t("Help")}</h1>
          <p className="text-sm text-ink-soft">{t("Everything Neat Planner can do, with shortcuts to each tab.")}</p>
        </div>
        <label className="flex h-11 items-center gap-2 rounded-xl border border-line bg-track px-3 sm:w-80">
          <Search size={16} className="text-ink-faint" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search help")} aria-label="Search help" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </label>
      </Card>

      <div className="flex flex-wrap gap-1.5">
        {CATS.map((c) => (
          <button key={c} type="button" onClick={() => setCat(c)} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-medium", cat === c ? "bg-inverse text-on-inverse" : "glass text-ink-soft hover:text-ink")}>
            {t(c)}
          </button>
        ))}
        <span className="mx-1 w-px self-stretch bg-line" />
        {GUIDES.map((g) => (
          <a key={g.id} href={`#${g.id}`} className="glass rounded-full px-3 py-1.5 text-[12px] font-medium text-ink-soft hover:text-ink">
            {t(g.title)}
          </a>
        ))}
      </div>

      {shown.length === 0 && <Card className="py-12 text-center text-sm text-ink-faint">{t("No help topics match")}</Card>}
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        {shown.map((g) => (
          <Card key={g.id} id={g.id} className="scroll-mt-32">
            <div className="mb-3 flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-track">
                <g.icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{t(g.cat)}</span>
                <span className="block font-semibold">{t(g.title)}</span>
              </span>
              {g.href && (
                <Link href={g.href} className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-inverse px-3 text-xs font-semibold text-on-inverse">
                  {t("Open")} <ArrowRight size={13} />
                </Link>
              )}
            </div>
            <ul className="space-y-2 text-sm leading-relaxed text-ink-soft">
              {g.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
