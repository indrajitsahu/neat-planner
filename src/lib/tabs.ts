export const TABS = [
  { slug: "today", label: "Today" },
  { slug: "work", label: "Work" },
  { slug: "calendar", label: "Calendar" },
  { slug: "notebook", label: "Notebook" },
  { slug: "money", label: "Money" },
  { slug: "groceries", label: "Groceries" },
  { slug: "self-care", label: "Self-care" },
  { slug: "fitness", label: "Fitness" },
  { slug: "rules", label: "Rules" },
  { slug: "travel", label: "Travel" },
  { slug: "friends", label: "Friends" },
] as const;

export type TabSlug = (typeof TABS)[number]["slug"];

// A saved order, minus removed tabs, plus any new tab at the end
export function orderTabs(order?: string[]) {
  const known = [...new Set(order ?? [])].filter((s) => TABS.some((t) => t.slug === s));
  return [...known.map((s) => TABS.find((t) => t.slug === s)!), ...TABS.filter((t) => !known.includes(t.slug))];
}
