import { addDays, startOfWeek } from "./date";
import { createTravelSeed } from "./travelSeed";
import type { ISODate, MoodLog, NutritionEntry, PlannerData, StepStatus } from "./types";

// Seed is generated relative to the first-run date so the prototype always looks "live".
export function createSeed(today: ISODate): PlannerData {
  const week = startOfWeek(today);
  const d = (offset: number) => addDays(today, offset);

  const selfCareSteps = [
    { id: "ms1", sectionId: "morning", product: "Gentle cleanser", note: "Low pH gel", toBuy: true },
    { id: "ms2", sectionId: "morning", product: "Light Up mask", note: "Rinse off", toBuy: false },
    { id: "ms3", sectionId: "morning", product: "Antioxidant serum", note: "Vitamin C", toBuy: false },
    { id: "ms4", sectionId: "morning", product: "Centella toner", note: "Soothing", toBuy: false },
    { id: "ms5", sectionId: "morning", product: "Eye cream", toBuy: false },
    { id: "ms6", sectionId: "morning", product: "Niacinamide gel", note: "Light", toBuy: false },
    { id: "ns1", sectionId: "night", product: "Gentle cleanser", toBuy: true },
    { id: "ns2", sectionId: "night", product: "Peptide spray", note: "Copper peptides", toBuy: false },
    { id: "ns3", sectionId: "night", product: "Eye cream", toBuy: false },
    { id: "ns4", sectionId: "night", product: "Night mask", note: "Last step", toBuy: false },
    { id: "hs1", sectionId: "hair", product: "Scalp oil", note: "Pre-wash, 1-2 h before", toBuy: false },
    { id: "hs2", sectionId: "hair", product: "Batana oil", note: "Pre-wash, lengths", toBuy: false },
    { id: "hs3", sectionId: "hair", product: "Clarifying shampoo", note: "Twice", toBuy: false },
    { id: "hs4", sectionId: "hair", product: "Conditioner", note: "Lengths only, 2-3 min", toBuy: true },
    { id: "hs5", sectionId: "hair", product: "Leave-in", note: "Damp lengths", toBuy: false },
    { id: "hs6", sectionId: "hair", product: "Dry oil", note: "1-2 pumps", toBuy: false },
  ];

  // Past days of this week get partial progress so the week strip rings vary.
  const selfCareLog: Record<ISODate, Record<string, StepStatus>> = {};
  const scheduleLog: Record<ISODate, string[]> = {};
  const trackerLog: Record<ISODate, Record<string, number>> = {};
  const waterLog: Record<ISODate, number> = {};
  const energyLog: Record<ISODate, number> = {};
  const stepsLog: Record<ISODate, number> = {};
  const moodLogs: Record<ISODate, MoodLog[]> = {};
  const moodCycle = ["Okay", "Good", "Bright", "Low", "Good", "Okay", "Good"] as const;
  const scheduleIds = ["sb1", "sb2", "sb3", "sb4", "sb5", "sb6"];
  for (let i = 0; i < 7; i++) {
    const day = addDays(week, i);
    if (day >= today) break;
    const ratio = [0.9, 0.6, 1, 0.75, 0.5, 0.85, 0.7][i];
    selfCareLog[day] = Object.fromEntries(
      selfCareSteps
        .slice(0, Math.round(selfCareSteps.length * ratio))
        .map((s, j) => [s.id, j === 1 ? "skipped" : "done"]),
    );
    scheduleLog[day] = scheduleIds.slice(0, Math.round(scheduleIds.length * ratio));
    trackerLog[day] = { mag: 1, vitd: ratio > 0.6 ? 1 : 0, b12: 1, read: ratio > 0.7 ? 1 : 0 };
    waterLog[day] = Math.round(8 * ratio);
    energyLog[day] = Math.max(1, Math.round(5 * ratio));
    stepsLog[day] = Math.round(4000 + 6000 * ratio);
    moodLogs[day] = [
      { id: `m${i}a`, timestamp: "08:30", level: moodCycle[i], feelings: [], factors: ["Sleep"] },
      { id: `m${i}b`, timestamp: "19:00", level: moodCycle[(i + 2) % 7], feelings: [], factors: ["Work"] },
    ];
  }
  selfCareLog[today] = { ms1: "skipped", ms3: "done", ms4: "done", ns2: "done" };
  scheduleLog[today] = ["sb1", "sb2"];
  trackerLog[today] = { mag: 1 };
  waterLog[today] = 3;
  energyLog[today] = 3;
  moodLogs[today] = [
    { id: "mt1", timestamp: "07:15", level: "Okay", feelings: ["Tired"], factors: ["Sleep"], note: "Slow start" },
    { id: "mt2", timestamp: "11:40", level: "Good", feelings: ["Focused", "Motivated"], factors: ["Work"] },
  ];

  return {
    settings: {
      theme: "light",
      currency: "INR",
      fitnessWeeklyGoal: 5,
      waterGoal: 8,
      palette: "warm-stone",
      paperTheme: "auto",
      fitnessPlan: ["Strength - upper body", "Run 5k", "Yoga", "Strength - legs", "HIIT", "Long walk", "Rest"],
      calorieGoal: 2000,
      confirmBeforeDelete: true,
      proteinGoal: 100,
    },
    dayMeta: {
      [today]: { subtitle: "Home day", selfCareTheme: "Recovery - wash day" },
      [d(1)]: { subtitle: "Office day", selfCareTheme: "Exfoliate night" },
    },
    tasks: [
      { id: "t1", title: "Planner edits", date: today, time: "10:00", priority: "high", done: true, createdAt: 1 },
      { id: "t2", title: "Planner landing page", date: today, time: "14:00", priority: "critical", done: false, inProgress: true, createdAt: 2 },
      { id: "t3", title: "Switch to new automation for accounts", date: today, priority: "medium", done: true, createdAt: 3 },
      { id: "t4", title: "Write captions for the launch post", date: today, priority: "low", done: false, createdAt: 4 },
      { id: "t5", title: "Invoice follow-ups", date: d(-1), priority: "medium", done: false, createdAt: 5 },
      { id: "t6", title: "Team sync notes", date: d(2), time: "11:00", priority: "low", done: false, createdAt: 6 },
    ],
    events: [
      { id: "e1", title: "Team meeting", date: d(1), time: "10:00" },
      { id: "e2", title: "Dentist", date: d(3), time: "16:30" },
      { id: "e3", title: "Mom's birthday", date: d(5) },
      { id: "e4", title: "Office day", date: d(-2) },
    ],
    workoutTypes: [
      { id: "yoga", name: "Yoga", color: "#9DB89A" },
      { id: "gym", name: "Gym", color: "#D98C5F" },
      { id: "walk", name: "Walk", color: "#8FA9C8" },
    ],
    workouts: [
      { id: "w1", typeId: "yoga", date: today, time: "06:20", durationMin: 30, done: true },
      { id: "w2", typeId: "gym", date: today, time: "08:30", durationMin: 60, done: false },
      ...[1, 2, 3, 4, 5, 6].map((i) => ({
        id: `wy${i}`,
        typeId: "yoga",
        date: d(i),
        time: "06:20",
        durationMin: 30,
        done: false,
      })),
      ...[-1, -2, -4, -6, -8, -9, -11, -13, -15, -16, -20, -23, -27, -30, -34].map((i) => ({
        id: `wp${-i}`,
        typeId: i % 2 === 0 ? "gym" : "yoga",
        date: d(i),
        time: "06:20",
        durationMin: i % 2 === 0 ? 60 : 30,
        done: true,
      })),
    ],
    selfCareSections: [
      { id: "morning", name: "Morning skin", color: "#E0A25E" },
      { id: "night", name: "Night skin", color: "#D9A0A8" },
      { id: "hair", name: "Hair", color: "#A3A09A" },
    ],
    selfCareSteps,
    selfCareLog,
    schedule: [
      { id: "sb1", time: "06:00", title: "Wake, lamp on, wash face, brush teeth", repeat: "daily" },
      { id: "sb2", time: "06:10", title: "Pranayama (5 min) + yoga", note: "By the lamp", repeat: "daily" },
      { id: "sb3", time: "06:45", title: "Skincare", note: "Morning routine", repeat: "daily" },
      { id: "sb4", time: "08:15", title: "Breakfast + supplements", repeat: "daily" },
      { id: "sb5", time: "09:00", title: "Deep work block", repeat: "daily" },
      { id: "sb6", time: "22:00", title: "Screens off, read", repeat: "daily" },
    ],
    scheduleLog,
    trackers: [
      { id: "kundalini", name: "Kundalini", note: "Right hand", target: 1 },
      { id: "mag", name: "Magnesium", target: 1 },
      { id: "vitd", name: "Vitamin D", target: 1 },
      { id: "b12", name: "B12", target: 1 },
      { id: "read", name: "Read a book", target: 1 },
    ],
    trackerLog,
    reminders: [{ id: "r1", text: "Renew gym membership", createdOn: d(-2) }],
    waterLog,
    energyLog,
    stepsLog,
    moodLogs,
    ...createPhase3Seed(today),
    nutritionLogs: createNutritionSeed(today),
    drafts: {},
    visionBoards: [],
    ...createTravelSeed(today),
  };
}

const MEALS: Omit<NutritionEntry, "id">[] = [
  { food: "Oats with banana", quantity: "1 bowl", calories: 380, protein: 12, mealType: "Breakfast", timestamp: "08:00" },
  { food: "Paneer wrap", quantity: "1", calories: 520, protein: 26, mealType: "Lunch", timestamp: "13:15" },
  { food: "Greek yogurt", quantity: "200 g", calories: 150, protein: 18, mealType: "Snack", timestamp: "16:30" },
  { food: "Dal, rice and salad", quantity: "1 plate", calories: 610, protein: 22, mealType: "Dinner", timestamp: "20:00" },
  { food: "Protein shake", quantity: "1 scoop", calories: 130, protein: 24, mealType: "Snack", timestamp: "18:00" },
  { food: "Egg omelette", quantity: "3 eggs", calories: 280, protein: 19, mealType: "Breakfast", timestamp: "08:30" },
];

// Two weeks of varied sample meals so the nutrition chart has a shape
export function createNutritionSeed(today: ISODate) {
  const logs: Record<ISODate, NutritionEntry[]> = {};
  for (let i = 13; i >= 1; i--) {
    const pick = MEALS.filter((_, j) => (i + j) % 3 !== 0 || j < 2);
    logs[addDays(today, -i)] = pick.map((m, j) => ({ ...m, id: `n${i}-${j}`, calories: m.calories + ((i * 37 + j * 11) % 90) - 45 }));
  }
  logs[today] = [{ ...MEALS[5], id: "nt-0" }, { ...MEALS[1], id: "nt-1" }];
  return logs;
}

// Groceries, Money, Notebook and Rules. Also used to fill these collections
// for users whose saved data predates Phase 3.
export function createPhase3Seed(today: ISODate) {
  const week = startOfWeek(today);
  const d = (offset: number) => addDays(today, offset);
  const month = today.slice(0, 7);
  const day = (n: number) => `${month}-${String(n).padStart(2, "0")}`;
  const pastDay = (n: number) => (day(n) <= today ? day(n) : today);

  return {
    groceryLists: [
      { id: "gl1", title: "Weekly shop", date: today, note: "Grocery trip after work" },
      { id: "selfcare-restock", title: "Self-care restock", date: d(-1), note: "From Self-care: to buy" },
    ],
    groceryItems: [
      { id: "gi1", listId: "gl1", name: "Tofu", qty: "2 blocks", got: false },
      { id: "gi2", listId: "gl1", name: "Cucumber", qty: "2", got: true },
      { id: "gi3", listId: "gl1", name: "Oats", qty: "1 kg", got: false },
      { id: "gi4", listId: "gl1", name: "Greek yogurt", got: false },
      { id: "gi5", listId: "gl1", name: "Spinach", qty: "1 bunch", got: false },
      { id: "gi6", listId: "selfcare-restock", name: "Gentle cleanser", got: false },
      { id: "gi7", listId: "selfcare-restock", name: "Conditioner", got: false },
    ],
    meals: [
      { id: "ml1", date: week, slot: "Lunch", text: "Overnight oats + protein bar" },
      { id: "ml2", date: addDays(week, 2), slot: "Lunch", text: "Overnight oats + protein bar" },
      { id: "ml3", date: addDays(week, 4), slot: "Lunch", text: "Overnight oats + protein bar" },
      { id: "ml4", date: addDays(week, 1), slot: "Dinner", text: "Dal, rice, salad" },
      { id: "ml5", date: addDays(week, 3), slot: "Dinner", text: "Tofu stir fry" },
    ],
    incomes: [
      { id: "in1", source: "Me", label: "Salary", amount: 85000, date: day(1) },
      { id: "in2", source: "Partner", label: "Salary", amount: 62000, date: day(1) },
      { id: "in3", source: "Me", label: "Freelance", amount: 18000, date: pastDay(9) },
    ],
    bills: [
      { id: "b1", name: "Rent + parking", amount: 32000, dueDay: 1, category: "rent" as const, paidMonths: [month] },
      { id: "b2", name: "Electricity", amount: 2400, dueDay: 2, category: "bills" as const, paidMonths: [month] },
      { id: "b3", name: "Internet", amount: 999, dueDay: 5, category: "bills" as const, paidMonths: [] },
      { id: "b4", name: "Phone", amount: 599, dueDay: 11, category: "bills" as const, paidMonths: [] },
      { id: "b5", name: "Car loan", amount: 9500, dueDay: 6, category: "loans" as const, paidMonths: [] },
      { id: "b6", name: "Credit card", amount: 6500, dueDay: 15, category: "loans" as const, paidMonths: [] },
      { id: "b7", name: "Streaming", amount: 649, dueDay: 18, category: "bills" as const, paidMonths: [] },
      { id: "b8", name: "Gym membership", amount: 2500, dueDay: 20, category: "bills" as const, paidMonths: [] },
    ],
    expenses: [
      { id: "x1", amount: 3450, note: "Weekly groceries", date: pastDay(2), category: "groceries" as const },
      { id: "x2", amount: 2000, note: "Fuel", date: pastDay(4), category: "fuel" as const },
      { id: "x3", amount: 1280, note: "Dinner out", date: pastDay(6), category: "fun" as const },
      { id: "x4", amount: 2899, note: "Running shoes", date: pastDay(8), category: "clothes" as const },
      { id: "x5", amount: 2150, note: "Vegetables + fruit", date: pastDay(9), category: "groceries" as const },
    ],
    pages: [
      {
        id: "p1",
        title: "Content ideas (lifestyle)",
        html: "<h2>Reels</h2><ul><li>Morning routine in 30 seconds</li><li>What I eat in a week</li><li>Desk setup tour</li></ul><p>Your life will never be the same once you start planning the night before.</p>",
        updatedAt: Date.now() - 86400000 * 2,
      },
      { id: "p2", title: "Untitled", html: "", updatedAt: Date.now() },
    ],
    ruleCategories: [
      { id: "rc1", name: "Non-negotiables", color: "#d66f8c" },
      { id: "rc2", name: "Morning", color: "#e0a25e" },
      { id: "rc3", name: "Work", color: "#5b8fd6" },
      { id: "rc4", name: "Money", color: "#6fa86b" },
      { id: "rc5", name: "Wind-down", color: "#8367d1" },
    ],
    rules: [
      { id: "r1", categoryId: "rc1", text: "Sleep 7+ hours", active: true },
      { id: "r2", categoryId: "rc1", text: "Move my body every day", note: "Even a 10 minute walk counts", active: true },
      { id: "r3", categoryId: "rc1", text: "No phone for the first 30 minutes", active: true },
      { id: "r4", categoryId: "rc2", text: "Lamp on, water, then pranayama", active: true },
      { id: "r5", categoryId: "rc2", text: "Plan the top 3 before opening email", active: true },
      { id: "r6", categoryId: "rc3", text: "Deep work before meetings", active: true },
      { id: "r7", categoryId: "rc3", text: "Batch replies at 12 and 5", active: false },
      { id: "r8", categoryId: "rc4", text: "Wait 48 hours before any non-essential buy", active: true },
      { id: "r9", categoryId: "rc4", text: "Log every expense the same day", active: true },
      { id: "r10", categoryId: "rc5", text: "Screens off by 10 pm", active: true },
      { id: "r11", categoryId: "rc5", text: "Lay out tomorrow's clothes", active: false },
    ],
  };
}
