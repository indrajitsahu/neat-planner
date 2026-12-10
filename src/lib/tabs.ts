export const TABS = [
  { slug: "today", label: "Today" },
  { slug: "work", label: "Work" },
  { slug: "calendar", label: "Calendar" },
  { slug: "groceries", label: "Groceries" },
  { slug: "self-care", label: "Self-care" },
  { slug: "fitness", label: "Fitness" },
  { slug: "notebook", label: "Notebook" },
  { slug: "money", label: "Money" },
  { slug: "rules", label: "Rules" },
] as const;

export type TabSlug = (typeof TABS)[number]["slug"];
