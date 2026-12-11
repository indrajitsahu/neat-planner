"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createNutritionSeed, createPhase3Seed, createSeed } from "@/lib/seed";
import { createTravelSeed } from "@/lib/travelSeed";
import { nextOccurrence } from "@/lib/tasks";
import { RESTOCK_LIST_ID, phase3Actions, type Phase3Actions } from "./phase3";
import { addDays, todayISO } from "@/lib/date";
import { uid } from "@/lib/utils";
import { LIMITS, sanitizeText } from "@/lib/security";
import { DEFAULT_PALETTE } from "@/lib/themes";
import type {
  CalendarEvent,
  Currency,
  DayMeta,
  PaperTheme,
  ISODate,
  MoodLog,
  NutritionEntry,
  PlannerData,
  Reminder,
  Trip,
  TripMessage,
  TravelFriend,
  DirectMessage,
  TripPlan,
  VisionBoard,
  Settings,
  ScheduleBlock,
  SelfCareSection,
  SelfCareStep,
  StepStatus,
  Theme,
  Tracker,
  Workout,
  WorkoutType,
  WorkTask,
} from "@/lib/types";

export const STORAGE_KEY = "planner-pebble";
const SCHEMA_VERSION = 7;

interface UIState {
  selectedDate: ISODate;
  hydrated: boolean;
}

type New<T> = Omit<T, "id">;

interface Actions {
  setSelectedDate: (date: ISODate) => void;
  setTheme: (theme: Theme) => void;
  setCurrency: (currency: Currency) => void;
  setDayMeta: (date: ISODate, patch: Partial<DayMeta>) => void;
  setPalette: (id: string, theme: Theme) => void;
  setPaperTheme: (p: PaperTheme) => void;
  setFitnessPlan: (weekday: number, text: string) => void;

  // Work
  addTask: (task: Omit<WorkTask, "id" | "createdAt" | "done">) => void;
  updateTask: (id: string, patch: Partial<WorkTask>) => void;
  toggleTask: (id: string) => void;
  copyTask: (id: string, date: ISODate) => void;
  moveTasks: (ids: string[], date: ISODate) => void;
  deleteTask: (id: string) => void;

  // Calendar
  addEvent: (event: New<CalendarEvent>) => void;
  updateEvent: (id: string, patch: Partial<CalendarEvent>) => void;
  deleteEvent: (id: string) => void;

  // Fitness
  addWorkout: (w: New<Workout>) => void;
  updateWorkout: (id: string, patch: Partial<Workout>) => void;
  toggleWorkout: (id: string) => void;
  deleteWorkout: (id: string) => void;
  addWorkoutType: (t: New<WorkoutType>) => void;
  updateWorkoutType: (id: string, patch: Partial<WorkoutType>) => void;
  deleteWorkoutType: (id: string) => void;
  setFitnessGoal: (n: number) => void;
  setSteps: (date: ISODate, n: number | undefined) => void;

  // Self-care
  cycleStep: (date: ISODate, stepId: string) => void;
  addSection: (s: New<SelfCareSection>) => void;
  updateSection: (id: string, patch: Partial<SelfCareSection>) => void;
  deleteSection: (id: string) => void;
  addStep: (s: New<SelfCareStep>) => void;
  updateStep: (id: string, patch: Partial<SelfCareStep>) => void;
  deleteStep: (id: string) => void;
  reorderSteps: (sectionId: string, ids: string[]) => void;
  toggleToBuy: (stepId: string) => void;

  // Today
  toggleScheduleBlock: (date: ISODate, id: string) => void;
  addScheduleBlock: (block: New<ScheduleBlock>) => void;
  removeScheduleBlock: (id: string) => void;
  setTrackerValue: (date: ISODate, id: string, value: number) => void;
  addTracker: (tracker: New<Tracker>) => void;
  removeTracker: (id: string) => void;
  addReminder: (text: string, date: ISODate, triggerAt?: string, sourceTab?: string) => void;
  updateReminder: (id: string, patch: Partial<Reminder>) => void;
  // Attach (or with no time, remove) the reminder of an item in any tab
  setItemReminder: (sourceTab: string, itemId: string, text: string, triggerAt: string | undefined) => void;
  setSetting: (patch: Partial<Settings>) => void;
  addBoard: (title: string) => string;
  updateBoard: (id: string, patch: Partial<VisionBoard>) => void;
  deleteBoard: (id: string) => void;
  upsertTrip: (trip: Trip) => void;
  deleteTrip: (id: string) => void;
  upsertPlan: (plan: TripPlan) => void;
  deletePlan: (id: string) => void;
  addTripMessage: (m: TripMessage) => void;
  updateTripMessage: (id: string, patch: Partial<TripMessage>) => void;
  loadSampleTrips: () => void;
  addFriend: (f: TravelFriend) => void;
  addDirectMessage: (m: DirectMessage) => void;
  updateDirectMessage: (id: string, patch: Partial<DirectMessage>) => void;
  deleteDirectMessage: (id: string) => void;
  deleteDirectThread: (email: string) => void;
  clearTripMessages: (tripId: string) => void;
  toggleReminder: (id: string, date: ISODate) => void;
  removeReminder: (id: string) => void;
  setWater: (date: ISODate, n: number) => void;
  setWaterGoal: (n: number) => void;
  setEnergy: (date: ISODate, n: number | undefined) => void;
  addMood: (date: ISODate, log: New<MoodLog>) => void;
  updateMood: (date: ISODate, id: string, patch: Partial<MoodLog>) => void;
  deleteMood: (date: ISODate, id: string) => void;

  addNutrition: (date: ISODate, entry: New<NutritionEntry>) => void;
  updateNutrition: (date: ISODate, id: string, patch: Partial<NutritionEntry>) => void;
  deleteNutrition: (date: ISODate, id: string) => void;
  setNutritionGoals: (patch: { calorieGoal?: number; proteinGoal?: number }) => void;
  setDraft: (key: string, value: string) => void;

  resetData: () => void;
  clearAllData: () => void;
  loadDemoData: () => void;
  removeDemoItems: () => void;
}

export type PlannerStore = PlannerData & UIState & Actions & Phase3Actions;

const patchById = <T extends { id: string }>(arr: T[], id: string, patch: Partial<T>) =>
  arr.map((x) => (x.id === id ? { ...x, ...patch } : x));

const setKey = <V>(rec: Record<string, V>, key: string, value: V | undefined) => {
  const next = { ...rec };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
};

// Blank planner: every collection empty, keeping the default settings shape
let demoIdCache: Set<string> | null = null;
function demoIds() {
  if (!demoIdCache) {
    demoIdCache = new Set();
    for (const v of Object.values(createSeed(todayISO())))
      if (Array.isArray(v)) for (const x of v) if (x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string") demoIdCache.add((x as { id: string }).id);
  }
  return demoIdCache;
}

export const emptyData = (): Omit<PlannerData, "settings"> => {
  const { settings: _s, ...seed } = createSeed(todayISO());
  return Object.fromEntries(
    Object.entries(seed).map(([k, v]) => [k, Array.isArray(v) ? [] : {}]),
  ) as Omit<PlannerData, "settings">;
};

export const usePlanner = create<PlannerStore>()(
  persist(
    (set) => ({
      ...createSeed(todayISO()),
      selectedDate: todayISO(),
      hydrated: false,

      setSelectedDate: (selectedDate) => set({ selectedDate }),
      setTheme: (theme) => set((s) => ({ settings: { ...s.settings, theme, palette: DEFAULT_PALETTE } })),
      setCurrency: (currency) => set((s) => ({ settings: { ...s.settings, currency } })),
      setPalette: (palette, theme) => set((s) => ({ settings: { ...s.settings, palette, theme } })),
      setPaperTheme: (paperTheme) => set((s) => ({ settings: { ...s.settings, paperTheme } })),
      setFitnessPlan: (i, text) =>
        set((s) => ({ settings: { ...s.settings, fitnessPlan: s.settings.fitnessPlan.map((t, j) => (j === i ? text : t)) } })),
      setDayMeta: (date, patch) =>
        set((s) => ({ dayMeta: { ...s.dayMeta, [date]: { ...s.dayMeta[date], ...patch } } })),

      addTask: (task) =>
        set((s) => ({ tasks: [...s.tasks, { ...task, title: sanitizeText(task.title, LIMITS.title), id: uid(), done: false, createdAt: Date.now() }] })),
      updateTask: (id, patch) =>
        set((s) => ({
          tasks: patchById(s.tasks, id, {
            ...patch,
            ...(patch.title !== undefined && { title: sanitizeText(patch.title, LIMITS.title) }),
            ...(patch.note !== undefined && { note: sanitizeText(patch.note, LIMITS.note) }),
          }),
        })),
      toggleTask: (id) =>
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return {};
          const tasks = s.tasks.map((x) => (x.id === id ? { ...x, done: !x.done, inProgress: false } : x));
          if (t.done || !t.repeat) return { tasks };
          // Completing a repeating task hands the repeat on to a fresh copy on its next date
          const next = nextOccurrence(t.date, t.repeat);
          if (t.repeatUntil && next > t.repeatUntil) return { tasks };
          const shift = (Date.parse(next) - Date.parse(t.date)) / 86400000;
          const newId = uid();
          const rem = s.reminders.find((r) => r.sourceItemId === id && !r.doneOn && r.triggerAt);
          const reminders = rem?.triggerAt
            ? [
                ...s.reminders,
                {
                  ...rem,
                  id: uid(),
                  sourceItemId: newId,
                  notified: false,
                  triggerAt: `${addDays(rem.triggerAt.slice(0, 10), shift)}${rem.triggerAt.slice(10)}`,
                  createdOn: addDays(rem.triggerAt.slice(0, 10), shift),
                },
              ]
            : s.reminders;
          return {
            reminders,
            tasks: [
              ...tasks.map((x) => (x.id === id ? { ...x, repeat: undefined, repeatUntil: undefined } : x)),
              {
                ...t,
                id: newId,
                date: next,
                done: false,
                inProgress: false,
                myDay: undefined,
                steps: t.steps?.map((st) => ({ ...st, done: false })),
                createdAt: Date.now(),
              },
            ],
          };
        }),
      copyTask: (id, date) =>
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          return t ? { tasks: [...s.tasks, { ...t, id: uid(), date, done: false, createdAt: Date.now() }] } : {};
        }),
      moveTasks: (ids, date) =>
        set((s) => ({ tasks: s.tasks.map((t) => (ids.includes(t.id) ? { ...t, date } : t)) })),
      deleteTask: (id) =>
        set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id), reminders: s.reminders.filter((r) => r.sourceItemId !== id) })),

      addEvent: (e) => set((s) => ({ events: [...s.events, { ...e, id: uid() }] })),
      updateEvent: (id, patch) => set((s) => ({ events: patchById(s.events, id, patch) })),
      deleteEvent: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),

      addWorkout: (w) => set((s) => ({ workouts: [...s.workouts, { ...w, id: uid() }] })),
      updateWorkout: (id, patch) => set((s) => ({ workouts: patchById(s.workouts, id, patch) })),
      toggleWorkout: (id) =>
        set((s) => ({
          workouts: s.workouts.map((w) => (w.id === id ? { ...w, done: !w.done } : w)),
        })),
      deleteWorkout: (id) => set((s) => ({ workouts: s.workouts.filter((w) => w.id !== id) })),
      addWorkoutType: (t) => set((s) => ({ workoutTypes: [...s.workoutTypes, { ...t, id: uid() }] })),
      updateWorkoutType: (id, patch) => set((s) => ({ workoutTypes: patchById(s.workoutTypes, id, patch) })),
      deleteWorkoutType: (id) =>
        set((s) => ({
          workoutTypes: s.workoutTypes.filter((t) => t.id !== id),
          workouts: s.workouts.filter((w) => w.typeId !== id),
        })),
      setFitnessGoal: (n) =>
        set((s) => ({ settings: { ...s.settings, fitnessWeeklyGoal: Math.min(14, Math.max(1, n)) } })),
      setSteps: (date, n) => set((s) => ({ stepsLog: setKey(s.stepsLog, date, n) })),

      // empty -> done -> skipped -> empty
      cycleStep: (date, stepId) =>
        set((s) => {
          const cur = s.selfCareLog[date]?.[stepId];
          const value: StepStatus | undefined =
            cur === undefined ? "done" : cur === "done" ? "skipped" : undefined;
          return { selfCareLog: { ...s.selfCareLog, [date]: setKey(s.selfCareLog[date] ?? {}, stepId, value) } };
        }),
      addSection: (sec) => set((s) => ({ selfCareSections: [...s.selfCareSections, { ...sec, id: uid() }] })),
      updateSection: (id, patch) => set((s) => ({ selfCareSections: patchById(s.selfCareSections, id, patch) })),
      deleteSection: (id) =>
        set((s) => ({
          selfCareSections: s.selfCareSections.filter((x) => x.id !== id),
          selfCareSteps: s.selfCareSteps.filter((x) => x.sectionId !== id),
        })),
      addStep: (step) => set((s) => ({ selfCareSteps: [...s.selfCareSteps, { ...step, id: uid() }] })),
      updateStep: (id, patch) => set((s) => ({ selfCareSteps: patchById(s.selfCareSteps, id, patch) })),
      deleteStep: (id) => set((s) => ({ selfCareSteps: s.selfCareSteps.filter((x) => x.id !== id) })),
      reorderSteps: (sectionId, ids) =>
        set((s) => {
          const byId = new Map(s.selfCareSteps.map((x) => [x.id, x]));
          return {
            selfCareSteps: [
              ...s.selfCareSteps.filter((x) => x.sectionId !== sectionId),
              ...ids.map((id) => byId.get(id)!).filter(Boolean),
            ],
          };
        }),
      // "To buy" steps are mirrored as items on a Groceries list
      toggleToBuy: (stepId) =>
        set((s) => {
          const step = s.selfCareSteps.find((x) => x.id === stepId);
          if (!step) return {};
          const toBuy = !step.toBuy;
          const hasList = s.groceryLists.some((l) => l.id === RESTOCK_LIST_ID);
          const groceryLists = hasList
            ? s.groceryLists
            : [...s.groceryLists, { id: RESTOCK_LIST_ID, title: "Self-care restock", date: s.selectedDate }];
          const sameItem = (i: { listId: string; name: string; got: boolean }) =>
            i.listId === RESTOCK_LIST_ID && i.name === step.product && !i.got;
          const groceryItems = toBuy
            ? s.groceryItems.some(sameItem)
              ? s.groceryItems
              : [...s.groceryItems, { id: uid(), listId: RESTOCK_LIST_ID, name: step.product, got: false }]
            : s.groceryItems.filter((i) => !sameItem(i));
          return { selfCareSteps: patchById(s.selfCareSteps, stepId, { toBuy }), groceryLists, groceryItems };
        }),

      toggleScheduleBlock: (date, id) =>
        set((s) => {
          const done = s.scheduleLog[date] ?? [];
          const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
          return { scheduleLog: { ...s.scheduleLog, [date]: next } };
        }),
      addScheduleBlock: (block) => set((s) => ({ schedule: [...s.schedule, { ...block, id: uid() }] })),
      removeScheduleBlock: (id) => set((s) => ({ schedule: s.schedule.filter((b) => b.id !== id) })),

      setTrackerValue: (date, id, value) =>
        set((s) => ({
          trackerLog: { ...s.trackerLog, [date]: { ...s.trackerLog[date], [id]: Math.max(0, value) } },
        })),
      addTracker: (tracker) => set((s) => ({ trackers: [...s.trackers, { ...tracker, id: uid() }] })),
      removeTracker: (id) => set((s) => ({ trackers: s.trackers.filter((t) => t.id !== id) })),

      addReminder: (text, date, triggerAt, sourceTab = "today") =>
        set((s) => ({
          reminders: [...s.reminders, { id: uid(), text, createdOn: triggerAt ? triggerAt.slice(0, 10) : date, triggerAt, sourceTab }],
        })),
      updateReminder: (id, patch) => set((s) => ({ reminders: patchById(s.reminders, id, patch) })),
      setItemReminder: (sourceTab, itemId, text, triggerAt) =>
        set((s) => {
          const rest = s.reminders.filter((r) => !(r.sourceItemId === itemId && !r.doneOn));
          if (!triggerAt) return { reminders: rest };
          return {
            reminders: [...rest, { id: uid(), text, createdOn: triggerAt.slice(0, 10), triggerAt, sourceTab, sourceItemId: itemId }],
          };
        }),
      setSetting: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      addBoard: (title) => {
        const id = uid();
        set((s) => ({ visionBoards: [...s.visionBoards, { id, title, style: "linen", items: [], updatedAt: Date.now() }] }));
        return id;
      },
      updateBoard: (id, patch) => set((s) => ({ visionBoards: patchById(s.visionBoards, id, { ...patch, updatedAt: Date.now() }) })),
      deleteBoard: (id) => set((s) => ({ visionBoards: s.visionBoards.filter((b) => b.id !== id) })),
      upsertTrip: (trip) =>
        set((s) => ({ trips: s.trips.some((t) => t.id === trip.id) ? s.trips.map((t) => (t.id === trip.id ? trip : t)) : [...s.trips, trip] })),
      deleteTrip: (id) =>
        set((s) => ({
          trips: s.trips.filter((t) => t.id !== id),
          tripPlans: s.tripPlans.filter((p) => p.tripId !== id),
          tripMessages: s.tripMessages.filter((m) => m.tripId !== id),
        })),
      upsertPlan: (plan) =>
        set((s) => ({
          tripPlans: s.tripPlans.some((p) => p.id === plan.id) ? s.tripPlans.map((p) => (p.id === plan.id ? plan : p)) : [...s.tripPlans, plan],
        })),
      deletePlan: (id) => set((s) => ({ tripPlans: s.tripPlans.filter((p) => p.id !== id) })),
      addTripMessage: (m) => set((s) => ({ tripMessages: [...s.tripMessages, { ...m, text: m.text && sanitizeText(m.text, LIMITS.message) }] })),
      updateTripMessage: (id, patch) => set((s) => ({ tripMessages: patchById(s.tripMessages, id, patch) })),
      loadSampleTrips: () =>
        set((s) => {
          const seed = createTravelSeed(todayISO());
          const has = new Set(s.trips.map((t) => t.id));
          return {
            trips: [...s.trips, ...seed.trips.filter((t) => !has.has(t.id))],
            tripPlans: [...s.tripPlans, ...seed.tripPlans.filter((p) => !has.has(p.tripId))],
            tripMessages: [...s.tripMessages, ...seed.tripMessages.filter((m) => !has.has(m.tripId))],
            ...(s.travelFriends.length ? {} : { travelFriends: seed.travelFriends, directMessages: seed.directMessages }),
          };
        }),
      addFriend: (raw) => {
        const f = { ...raw, email: sanitizeText(raw.email, LIMITS.email).trim().toLowerCase(), nickname: raw.nickname && sanitizeText(raw.nickname, LIMITS.name) };
        set((s) => ({ travelFriends: [...s.travelFriends.filter((x) => x.email !== f.email), f] }));
      },
      addDirectMessage: (m) => set((s) => ({ directMessages: [...s.directMessages, m] })),
      updateDirectMessage: (id, patch) => set((s) => ({ directMessages: patchById(s.directMessages, id, patch) })),
      deleteDirectMessage: (id) => set((s) => ({ directMessages: s.directMessages.filter((m) => m.id !== id) })),
      deleteDirectThread: (email) => set((s) => ({ directMessages: s.directMessages.filter((m) => m.friendEmail !== email) })),
      clearTripMessages: (tripId) => set((s) => ({ tripMessages: s.tripMessages.filter((m) => m.tripId !== tripId) })),
      toggleReminder: (id, date) =>
        set((s) => ({
          reminders: s.reminders.map((r) => (r.id === id ? { ...r, doneOn: r.doneOn ? undefined : date } : r)),
        })),
      removeReminder: (id) => set((s) => ({ reminders: s.reminders.filter((r) => r.id !== id) })),

      setWater: (date, n) => set((s) => ({ waterLog: { ...s.waterLog, [date]: Math.max(0, n) } })),
      setWaterGoal: (n) => set((s) => ({ settings: { ...s.settings, waterGoal: Math.min(20, Math.max(1, n)) } })),
      setEnergy: (date, n) => set((s) => ({ energyLog: setKey(s.energyLog, date, n) })),
      addMood: (date, log) =>
        set((s) => ({ moodLogs: { ...s.moodLogs, [date]: [...(s.moodLogs[date] ?? []), { ...log, id: uid() }] } })),
      updateMood: (date, id, patch) =>
        set((s) => ({ moodLogs: { ...s.moodLogs, [date]: patchById(s.moodLogs[date] ?? [], id, patch) } })),
      deleteMood: (date, id) =>
        set((s) => ({
          moodLogs: { ...s.moodLogs, [date]: (s.moodLogs[date] ?? []).filter((m) => m.id !== id) },
        })),

      addNutrition: (date, entry) =>
        set((s) => ({ nutritionLogs: { ...s.nutritionLogs, [date]: [...(s.nutritionLogs[date] ?? []), { ...entry, id: uid() }] } })),
      updateNutrition: (date, id, patch) =>
        set((s) => ({ nutritionLogs: { ...s.nutritionLogs, [date]: patchById(s.nutritionLogs[date] ?? [], id, patch) } })),
      deleteNutrition: (date, id) =>
        set((s) => ({ nutritionLogs: { ...s.nutritionLogs, [date]: (s.nutritionLogs[date] ?? []).filter((n) => n.id !== id) } })),
      setNutritionGoals: (patch) =>
        set((s) => ({
          settings: {
            ...s.settings,
            ...(patch.calorieGoal !== undefined && { calorieGoal: Math.max(500, Math.round(patch.calorieGoal)) }),
            ...(patch.proteinGoal !== undefined && { proteinGoal: Math.max(10, Math.round(patch.proteinGoal)) }),
          },
        })),
      setDraft: (key, value) => set((s) => ({ drafts: setKey(s.drafts, key, value || undefined) })),

      resetData: () => set({ ...createSeed(todayISO()) }),
      // Both keep appearance settings (theme, currency, goals); only the planner content changes
      clearAllData: () => set((s) => ({ ...emptyData(), settings: s.settings })),
      loadDemoData: () => set((s) => ({ ...createSeed(todayISO()), settings: s.settings })),
      // Sample items have fixed ids and real ones random ids, so any sample that leaked into an account can go
      removeDemoItems: () =>
        set((s) => {
          const ids = demoIds();
          const patch: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(s)) {
            if (!Array.isArray(v)) continue;
            const kept = v.filter((x: { id?: string }) => !(x && typeof x === "object" && x.id && ids.has(x.id)));
            if (kept.length !== v.length) patch[k] = kept;
          }
          return patch;
        }),

      ...phase3Actions(set),
    }),
    {
      name: STORAGE_KEY,
      version: SCHEMA_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => {
        const { selectedDate: _d, hydrated: _h, ...rest } = s;
        return Object.fromEntries(
          Object.entries(rest).filter(([, v]) => typeof v !== "function"),
        ) as unknown as PlannerData;
      },
      migrate: (persisted, version) => {
        // Account data (cache owned by a signed-in user) never gets samples filled in
        const account = typeof localStorage !== "undefined" && !!localStorage.getItem("neat-owner");
        const demo = createSeed(todayISO());
        const seed = (account ? { ...demo, ...emptyData(), settings: demo.settings } : demo) as PlannerData;
        const old = persisted as Partial<PlannerData>;
        const s: PlannerData = { ...seed, ...old, settings: { ...seed.settings, ...old.settings } };
        if (version < 2) {
          // v1 kept water as a counter tracker; v2 has a dedicated water log
          s.waterLog = Object.fromEntries(
            Object.entries(s.trackerLog).map(([date, v]) => [date, v.water ?? 0]),
          );
          s.trackers = s.trackers.filter((t) => t.id !== "water");
          s.energyLog = old.energyLog ?? {};
          s.stepsLog = old.stepsLog ?? {};
          s.moodLogs = old.moodLogs ?? seed.moodLogs;
        }
        if (version < 3 && !account) {
          // Phase 3 collections were empty placeholders before; fill any still empty with samples
          const p3 = createPhase3Seed(todayISO());
          for (const key of Object.keys(p3) as (keyof typeof p3)[]) {
            if (!old[key]?.length) (s as unknown as Record<string, unknown>)[key] = p3[key];
          }
        }
        if (version < 5) {
          s.nutritionLogs = old.nutritionLogs ?? (account ? {} : createNutritionSeed(todayISO()));
          s.drafts = old.drafts ?? {};
        }
        if (version < 6) s.visionBoards = old.visionBoards ?? [];
        if (version < 7) {
          // Existing data starts with no trips; the Travel tab offers the samples
          s.trips = old.trips ?? [];
          s.tripPlans = old.tripPlans ?? [];
          s.tripMessages = old.tripMessages ?? [];
        }
        if (version < 4) {
          // 4 priority levels became 5; "none" maps to the lowest
          s.tasks = s.tasks.map((t) => ((t.priority as string) === "none" ? { ...t, priority: "low" } : t));
        }
        return s;
      },
      onRehydrateStorage: () => () => {
        usePlanner.setState({ hydrated: true });
      },
    },
  ),
);

// Call once on the client: loads localStorage and keeps other tabs in sync.
export function initPlannerStore() {
  usePlanner.persist.rehydrate();
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) usePlanner.persist.rehydrate();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
