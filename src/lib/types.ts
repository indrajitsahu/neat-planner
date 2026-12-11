// Single source of truth schema. Shapes map 1:1 to Supabase tables in Phase 4
// (each array -> table with user_id; each per-date log -> table keyed by (date, item_id)).

export type ISODate = string; // "YYYY-MM-DD", local time
export type Time = string; // "HH:mm", 24h

export type Theme = "light" | "dark";
export type Currency = "INR" | "USD";
export type Priority = "low" | "medium" | "high" | "highest" | "critical";
export type PaperTheme = "light" | "dark" | "auto";

// Today grid cell: column x, width w and row y in 8px rows; heights come from the cards themselves
export type GridCell = { i: string; x: number; y: number; w: number };

export interface Settings {
  theme: Theme;
  currency: Currency;
  fitnessWeeklyGoal: number;
  waterGoal: number;
  palette: string; // colour theme id, see lib/themes.ts
  paperTheme: PaperTheme;
  fitnessPlan: string[]; // Mon..Sun plan text
  calorieGoal: number;
  proteinGoal: number;
  desktopNotifications?: boolean;
  confirmBeforeDelete?: boolean; // undefined counts as on
  todayGridLayout?: { lg?: GridCell[]; md?: GridCell[] };
  navTabOrder?: string[];
  notifs?: { read: string[]; dismissed: string[]; toasted: string[]; snoozed: Record<string, number> };
  activeTripId?: string;
  language?: string;
}

// Vision board. Positions and sizes are fractions of the board width, like notebook images
export type BoardItemKind = "photo" | "sticker" | "text" | "note" | "tape" | "pin";

export interface BoardItem {
  id: string;
  kind: BoardItemKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  z: number;
  src?: string; // photo, or an SVG sticker as a data URL
  emoji?: string; // built-in sticker
  badge?: string; // built-in word sticker
  frame?: "polaroid" | "rounded" | "none";
  text?: string;
  font?: "sans" | "serif" | "hand";
  size?: number; // text size as a fraction of board width
  color?: string;
  align?: "left" | "center" | "right";
  background?: string; // text card fill (colour or gradient)
  variant?: string; // tape: solid | pastel | striped; pin: pin | clip
}

export interface VisionBoard {
  id: string;
  title: string;
  style: string;
  items: BoardItem[];
  updatedAt: number;
}

// Nutrition
export type MealType = "Breakfast" | "Lunch" | "Dinner" | "Snack";

export interface NutritionEntry {
  id: string;
  food: string;
  quantity?: string;
  calories: number;
  protein: number; // grams
  mealType: MealType;
  timestamp: Time;
}

// Mood (Apple Health "State of Mind" style, many timestamped entries per day)
export type MoodLevel = "Heavy" | "Low" | "Okay" | "Good" | "Bright";

export interface MoodLog {
  id: string;
  timestamp: Time;
  level: MoodLevel;
  feelings: string[];
  factors: string[];
  note?: string;
}

export interface DayMeta {
  subtitle?: string; // "Home day", "Work day"
  selfCareTheme?: string; // "Recovery - wash day"
}

// Work
export interface TaskRepeat {
  every: number;
  unit: "day" | "week" | "month" | "year";
  weekdays?: boolean; // daily, skipping Saturday and Sunday
}

export interface TaskStep {
  id: string;
  text: string;
  done: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number; // bytes, after compression
  data: string; // data URL
}

// All later fields are optional so tasks saved before they existed keep working
export interface WorkTask {
  id: string;
  title: string;
  date: ISODate; // the day it is planned for, also its due date
  time?: Time; // undefined = Anytime
  priority: Priority;
  done: boolean;
  inProgress?: boolean;
  createdAt: number;
  starred?: boolean;
  myDay?: ISODate; // day it was added to My Day; lapses on later days
  steps?: TaskStep[];
  note?: string;
  repeat?: TaskRepeat;
  repeatUntil?: ISODate;
  attachments?: Attachment[];
}

// Calendar
export interface CalendarEvent {
  id: string;
  title: string;
  date: ISODate;
  time?: Time;
  note?: string;
  color?: string;
}

// Fitness
export interface WorkoutType {
  id: string;
  name: string;
  color: string;
}

export interface Workout {
  id: string;
  typeId: string;
  date: ISODate;
  time?: Time;
  durationMin: number;
  notes?: string;
  done: boolean;
}

// Self-care: sections + steps are a template, completion is logged per date
export interface SelfCareSection {
  id: string;
  name: string;
  color: string;
}

export interface SelfCareStep {
  id: string;
  sectionId: string;
  product: string;
  note?: string;
  toBuy: boolean;
}

export type StepStatus = "done" | "skipped";

// Today
export interface ScheduleBlock {
  id: string;
  time: Time;
  title: string;
  note?: string;
  repeat: "daily" | ISODate; // daily template or one-off date
}

export interface Tracker {
  id: string;
  name: string;
  note?: string;
  target: number; // 1 = simple check habit, >1 = counter (e.g. 8 glasses)
  unit?: string;
}

export type ReminderRepeat = "daily" | "weekly" | "monthly";

// One collection for every reminder: plain Today ones, and ones attached to an item in any tab
export interface Reminder {
  id: string;
  text: string;
  createdOn: ISODate;
  doneOn?: ISODate; // shown on every day from createdOn until doneOn
  triggerAt?: string; // local "YYYY-MM-DDTHH:mm"; untimed reminders never notify
  sourceTab?: string; // tab slug the reminder belongs to
  sourceItemId?: string;
  repeat?: ReminderRepeat;
  notified?: boolean;
}

// Groceries (Phase 3)
export interface GroceryList {
  id: string;
  title: string;
  date: ISODate;
  note?: string;
}

export interface GroceryItem {
  id: string;
  listId: string;
  name: string;
  qty?: string;
  got: boolean;
}

export interface Meal {
  id: string;
  date: ISODate;
  slot: string; // "Lunch", "Dinner", ...
  text: string;
}

// Money (Phase 3)
export type ExpenseCategory =
  | "groceries"
  | "rent"
  | "fuel"
  | "bills"
  | "loans"
  | "fun"
  | "clothes"
  | "other";

export interface Expense {
  id: string;
  amount: number;
  note?: string;
  date: ISODate;
  category: ExpenseCategory;
}

export interface Bill {
  id: string;
  name: string;
  amount: number;
  dueDay: number; // day of month
  category: ExpenseCategory;
  paidMonths: string[]; // "YYYY-MM"
}

export interface Income {
  id: string;
  source: string;
  label: string;
  amount: number;
  date: ISODate;
}

// Notebook (Phase 3)
// Placed image; x, y, width and height are fractions of the paper width so layout survives resizing
export interface NoteImage {
  id: string;
  src: string; // compressed data URL
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
}

export interface NotePage {
  id: string;
  title: string;
  html: string;
  drawing?: string; // dataURL of canvas layer
  images?: NoteImage[];
  updatedAt: number;
}

// Rules (Phase 3)
export interface RuleCategory {
  id: string;
  name: string;
  color: string;
}

export interface Rule {
  id: string;
  categoryId: string;
  text: string;
  note?: string;
  active: boolean;
}

// Travel
export interface TripMember {
  name: string;
  email?: string;
  color: string;
  avatar?: string; // profile photo URL
  owner?: boolean;
  you?: boolean; // the signed-in user
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  start: ISODate;
  end: ISODate;
  time?: Time;
  cover: string; // preset key, data URL or https URL
  lat?: number;
  lng?: number;
  members: TripMember[];
  ownerId?: string; // set once shared to the cloud
  ownerName?: string;
  ownerEmail?: string;
}

export interface TripPlan {
  id: string;
  tripId: string;
  title: string;
  date: ISODate;
  time?: Time;
  endTime?: Time;
  location?: string;
  lat?: number;
  lng?: number;
  cover?: string;
  notes?: string;
}

export interface TripProposal {
  title: string;
  date: ISODate;
  time?: Time;
  location?: string;
  cover?: string;
  status: "pending" | "accepted" | "rejected";
}

export interface TripMessage {
  id: string;
  tripId: string;
  authorId: string; // "me" for local messages, a user id for shared trips
  authorName: string;
  text?: string;
  proposal?: TripProposal;
  at: number;
}

// Travel friends (by email) and direct messages; guests keep them locally, signed-in users in Supabase
export interface TravelFriend {
  email: string;
  nickname?: string;
}

// Rich content shared in a direct message
export type DmAttachment =
  | { type: "photo"; dataUrl: string; caption?: string }
  | { type: "reminder"; title: string; triggerAt: string; sourceTab?: string; saved?: boolean }
  | { type: "event" | "proposal"; title: string; date: ISODate; time?: Time; location?: string; cover?: string; status?: "pending" | "accepted" | "declined" };

export interface DirectMessage {
  id: string;
  friendEmail: string; // the other person in the conversation
  fromMe: boolean;
  authorName: string;
  text?: string;
  proposal?: TripProposal;
  attachment?: DmAttachment;
  at: number;
}

export interface PlannerData {
  settings: Settings;
  dayMeta: Record<ISODate, DayMeta>;
  tasks: WorkTask[];
  events: CalendarEvent[];
  workoutTypes: WorkoutType[];
  workouts: Workout[];
  selfCareSections: SelfCareSection[];
  selfCareSteps: SelfCareStep[];
  selfCareLog: Record<ISODate, Record<string, StepStatus>>;
  schedule: ScheduleBlock[];
  scheduleLog: Record<ISODate, string[]>;
  trackers: Tracker[];
  trackerLog: Record<ISODate, Record<string, number>>;
  reminders: Reminder[];
  waterLog: Record<ISODate, number>;
  energyLog: Record<ISODate, number>;
  stepsLog: Record<ISODate, number>;
  moodLogs: Record<ISODate, MoodLog[]>;
  groceryLists: GroceryList[];
  groceryItems: GroceryItem[];
  meals: Meal[];
  expenses: Expense[];
  bills: Bill[];
  incomes: Income[];
  pages: NotePage[];
  ruleCategories: RuleCategory[];
  rules: Rule[];
  nutritionLogs: Record<ISODate, NutritionEntry[]>;
  drafts: Record<string, string>; // unfinished form inputs, kept across refreshes
  visionBoards: VisionBoard[];
  trips: Trip[];
  tripPlans: TripPlan[];
  tripMessages: TripMessage[];
  travelFriends: TravelFriend[];
  directMessages: DirectMessage[];
}
