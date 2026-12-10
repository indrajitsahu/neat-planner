# Neat Planner

A calm, all-in-one personal life planner for the web. Plan your day, track habits and moods, manage money, groceries, notes and personal rules - in one responsive app with a frosted-glass design, light and dark themes, and smooth animations.

All data is stored locally in your browser (no account needed). Cloud sync with Supabase is planned.

## Features

| Tab | What it does |
| --- | --- |
| **Today** | Daily dashboard: overall progress ring, schedule, reminders, coming-up events, and trackers for water, mood and energy. |
| **Work** | Day-by-day task list with times, priorities, copy/move tasks, and "move all unfinished to today". |
| **Calendar** | Month and week views with events and daily mood dots. |
| **Fitness** | Workout log, custom workout types, weekly goal, training-day overview and step counts. |
| **Self-care** | Routines split into sections with step status (done/skipped), a "to buy" list that syncs to Groceries, and a mood timeline. |
| **Money** | Month/week overview of income vs spending, bills with paid toggles, income sources, category breakdown with donut/bar charts, and Excel/CSV import and export with column mapping. |
| **Groceries** | Multiple shopping lists with quantities and check-off, plus a weekly meal planner with "copy last week". |
| **Notebook** | Pages with a rich-text editor (headings, lists, formatting, colours) on lined paper, plus pencil, marker and eraser drawing on top. |
| **Rules** | Personal rules grouped by category, with active/paused toggles, inline editing and drag-to-reorder. |

Also included:

- Apple Health-style mood logging with feelings, factors and notes, shown on an interactive timeline
- Light and dark themes, INR or USD currency
- Changes sync instantly across open browser tabs
- Responsive layout: top navigation on desktop, bottom tab bar on mobile

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + React + TypeScript
- [Tailwind CSS](https://tailwindcss.com) v4
- [Zustand](https://zustand.docs.pmnd.rs) with `localStorage` persistence
- [Framer Motion](https://motion.dev) for animations and drag-to-reorder
- [Recharts](https://recharts.org) for charts
- [SheetJS](https://sheetjs.com) for `.xlsx` / `.csv` import and export (vendored in `vendor/`)
- [Lucide](https://lucide.dev) icons

## Getting started

Requirements: Node.js 20 or newer.

```bash
git clone https://github.com/indrajitsahu/neat-planner.git
cd neat-planner
npm install
npm run dev
```

Open http://localhost:3000. The app starts with sample data so every tab has something to show.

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
  app/            Routes (one folder per tab) and the root layout
  components/     Shared UI (cards, modals, inputs) and the app shell
  features/       One folder per tab with its views and components
  lib/            Types, date/money/mood helpers, sample data
  store/          Zustand store, persistence, migrations and selectors
vendor/           SheetJS package tarball
```

## Data and privacy

Everything you enter stays in your browser's `localStorage` under a single key. Nothing is sent to a server. Clearing site data resets the app to the sample data.

## Deployment

The app deploys to [Vercel](https://vercel.com) with no configuration: import the repository and deploy. No environment variables are needed yet.

## Roadmap

- Sign in with Google, email/password and phone
- Supabase database and cross-device sync
