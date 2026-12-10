"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { usePlanner } from "./index";
import { dayProgress } from "./selectors";
import type { ISODate } from "@/lib/types";

export function useProgressSource() {
  return usePlanner(
    useShallow((s) => ({
      tasks: s.tasks,
      workouts: s.workouts,
      selfCareSections: s.selfCareSections,
      selfCareSteps: s.selfCareSteps,
      selfCareLog: s.selfCareLog,
      schedule: s.schedule,
      scheduleLog: s.scheduleLog,
      trackers: s.trackers,
      trackerLog: s.trackerLog,
    })),
  );
}

export function useDayProgress(date: ISODate) {
  const src = useProgressSource();
  return useMemo(() => dayProgress(src, date), [src, date]);
}
