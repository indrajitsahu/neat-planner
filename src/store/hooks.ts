"use client";

import { useEffect, useMemo, useState } from "react";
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

// Text input whose unfinished value survives refreshes (and syncs when signed in).
// Writes to the store are debounced so typing stays fast.
export function useDraft(key: string) {
  const setDraft = usePlanner((s) => s.setDraft);
  const [value, setValue] = useState(() => usePlanner.getState().drafts[key] ?? "");
  useEffect(() => {
    const t = window.setTimeout(() => {
      if ((usePlanner.getState().drafts[key] ?? "") !== value) setDraft(key, value);
    }, 400);
    return () => window.clearTimeout(t);
  }, [key, value, setDraft]);
  return [value, setValue] as const;
}
