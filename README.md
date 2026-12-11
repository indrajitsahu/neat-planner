# Neat Planner

A calm, all-in-one personal life planner for the web. Plan your day, work, money, trips, notes, fitness and self-care in one place, chat with friends, and climb the leaderboard. It runs in any browser with a frosted-glass design, light and dark themes, 11 languages and smooth animations.

Use it as a guest (everything stays on your device) or sign in to sync across devices with Supabase.

## Features

| Tab | What it does |
| --- | --- |
| **Today** | Free-placement bento dashboard: progress ring, week strip, Work, Fitness, Self-care, Nutrition, Trackers, Schedule, Coming up and Reminders cards. |
| **Work** | Tasks with due dates, priorities, repeats, reminders, notes and file attachments. |
| **Calendar** | Month and week views with events and daily mood dots. |
| **Notebook** | Rich-text pages on lined paper with pen, marker and eraser, pasted or uploaded images you can move, resize and rotate, and a Vision Board with photos, stickers and notes. |
| **Money** | Income vs spending, bills, categories with charts, and Excel/CSV import and export with column mapping. |
| **Groceries** | Shopping lists and a weekly meal planner. |
| **Self-care** | Routines with step status, a "to buy" list linked to Groceries, and a mood timeline. |
| **Fitness** | Workout log, weekly goal, steps and a nutrition tracker. |
| **Rules** | Personal rules by category with active/paused toggles and drag-to-reorder. |
| **Travel** | Trips with covers, day plans, a map, shared trips with friends, trip chat and activity proposals. |
| **Friends** | Chat by email with photos, shared reminders, events and proposals; live messages when signed in. Includes the Leaderboard and invites. |

Also included:

- **Welcome tour**: a welcome card on the first visit, and a Welcome button beside the logo to see it again (with confetti)
- **Leaderboard** (Friends tab): one live timer of active time, Global top 100 and a Friends board, with your Global and Friends ranks
- **Invites**: a personal referral link (`/?ref=CODE`) with WhatsApp and email sharing, and a list of friends who joined
- **Notification center**: reminders, messages, trips, schedule and bills in one place, with snooze, filters and toasts
- **Help center** at `/help` with searchable guides for every tab
- **Customizable navigation**: reorder tabs, a 9-dot launcher and a mobile dock
- **Themes and languages**: light/dark mode, colour themes, 11 languages, INR or USD with a live rate
- **Auto sign-out** after 7 minutes of inactivity (with a 60-second warning), so idle time can't climb the board

## Security

- Each signed-in user's data is isolated with Supabase row-level security
- Only one active Neat Planner tab per browser. Signing in, out or switching account in one tab updates the others, and cloud saves always check that they belong to the signed-in user
- Strict security headers: Content-Security-Policy, HSTS, frame blocking and a locked-down Permissions-Policy
- `/api/*` routes accept only allow-listed origins (never a wildcard CORS header)
- Uploads are checked: images must be PNG, JPEG, WebP or GIF and are re-encoded (which strips metadata); task attachments allow PDF, images, TXT, CSV, XLSX and DOCX up to 2 MB; SVG, HTML and scripts are always refused
- User text, links and rich-text pages are sanitized before they are saved or shown

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router) + React + TypeScript
- [Tailwind CSS](https://tailwindcss.com) v4
- [Supabase](https://supabase.com) for auth (email/password and Google), cloud sync, realtime chat and the leaderboard
- [Zustand](https://zustand.docs.pmnd.rs) with `localStorage` persistence
- [Framer Motion](https://motion.dev) for animations
- [dnd-kit](https://dndkit.com) and [react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) for drag and drop
- [Leaflet](https://leafletjs.com) with OpenStreetMap for trip maps
- [Recharts](https://recharts.org) for charts
- [SheetJS](https://sheetjs.com) for `.xlsx` / `.csv` import and export (vendored in `vendor/`)
- [Lucide](https://lucide.dev) icons and [Iconify](https://iconify.design) stickers

## Getting started

Requirements: Node.js 20 or newer.

```bash
git clone https://github.com/indrajitsahu/neat-planner.git
cd neat-planner
npm install
npm run dev
```

Open http://localhost:3000. Without Supabase settings the app runs in guest mode with sample data, so every tab has something to show.

### Supabase (accounts and sync)

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the SQL editor. It is safe to re-run whenever it changes.
3. Create `.env.local`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   # Optional: an extra origin allowed to call /api/*
   NEXT_PUBLIC_SITE_URL=https://your-domain.com
   ```

4. For Google sign-in, enable the Google provider in Supabase and add `https://your-domain.com/auth/callback` (and `http://localhost:3000/auth/callback`) to the allowed redirect URLs.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | Run the TypeScript compiler without emitting files |

## Project structure

```
src/
  app/            Routes (one folder per tab), API routes and the auth callback
  components/     Shared UI, the app shell, session and inactivity guards
  features/       One folder per tab, plus friends, notifications, help and welcome
  i18n/           Translations
  lib/            Sync, usage timer, security helpers, types and utilities
  store/          Zustand store, persistence and selectors
  proxy.ts        Session refresh and API origin checks
supabase/
  schema.sql      Tables, row-level security and RPC functions
vendor/           SheetJS package tarball
```

## Data and privacy

As a guest, everything stays in your browser's `localStorage`. When you sign in, your planner is saved to your own row in Supabase, readable only by you. Guest data is never uploaded to an account. The global leaderboard shows names only; emails appear only on your Friends board, for people you added or messaged.

## Deployment

Deploys to [Vercel](https://vercel.com): import the repository, add the environment variables above, and deploy. Pushing to `main` deploys automatically.
