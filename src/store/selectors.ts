import { onDate } from "@/lib/tasks";
import { pct } from "@/lib/utils";
import type { ISODate, PlannerData } from "@/lib/types";

export interface Count {
  done: number;
  total: number;
  pct: number;
}

const count = (done: number, total: number): Count => ({ done, total, pct: pct(done, total) });

type Source = Pick<
  PlannerData,
  | "tasks"
  | "workouts"
  | "selfCareSections"
  | "selfCareSteps"
  | "selfCareLog"
  | "schedule"
  | "scheduleLog"
  | "trackers"
  | "trackerLog"
>;

export const scheduleFor = (s: Pick<PlannerData, "schedule">, date: ISODate) =>
  s.schedule
    .filter((b) => b.repeat === "daily" || b.repeat === date)
    .sort((a, b) => a.time.localeCompare(b.time));

export function dayProgress(s: Source, date: ISODate) {
  const tasks = s.tasks.filter((t) => onDate(t, date));
  const workouts = s.workouts.filter((w) => w.date === date);
  const log = s.selfCareLog[date] ?? {};
  const sections = s.selfCareSections.map((sec) => {
    const steps = s.selfCareSteps.filter((st) => st.sectionId === sec.id);
    return { ...sec, ...count(steps.filter((st) => log[st.id] === "done").length, steps.length) };
  });
  const blocks = scheduleFor(s, date);
  const doneBlocks = s.scheduleLog[date] ?? [];
  const tLog = s.trackerLog[date] ?? {};

  const work = count(tasks.filter((t) => t.done).length, tasks.length);
  const fitness = count(workouts.filter((w) => w.done).length, workouts.length);
  const selfCare = count(
    sections.reduce((a, x) => a + x.done, 0),
    sections.reduce((a, x) => a + x.total, 0),
  );
  const schedule = count(blocks.filter((b) => doneBlocks.includes(b.id)).length, blocks.length);
  const trackers = count(
    s.trackers.filter((t) => (tLog[t.id] ?? 0) >= t.target).length,
    s.trackers.length,
  );
  const wellness = count(fitness.done + selfCare.done, fitness.total + selfCare.total);
  const overall = count(
    work.done + wellness.done + schedule.done + trackers.done,
    work.total + wellness.total + schedule.total + trackers.total,
  );

  return { tasks, workouts, sections, work, fitness, selfCare, schedule, trackers, wellness, overall };
}
