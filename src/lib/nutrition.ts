import type { ISODate, NutritionEntry, Workout, WorkoutType } from "./types";

// Rough kcal per minute by activity name; good enough for a daily estimate
const BURN_RATES: [RegExp, number][] = [
  [/hiit|circuit|crossfit/i, 12],
  [/run|jog|sprint/i, 11],
  [/swim/i, 9],
  [/cycl|bike|spin/i, 8],
  [/gym|strength|weights|lift/i, 6],
  [/dance|zumba/i, 6],
  [/yoga|pilates|stretch/i, 4],
  [/walk|hike/i, 4],
];
const DEFAULT_RATE = 6;

export const burnRate = (typeName = "") => BURN_RATES.find(([re]) => re.test(typeName))?.[1] ?? DEFAULT_RATE;

// Estimated kcal burned by completed workouts on a date
export const workoutBurn = (date: ISODate, workouts: Workout[], types: WorkoutType[]) =>
  Math.round(
    workouts
      .filter((w) => w.date === date && w.done)
      .reduce((a, w) => a + w.durationMin * burnRate(types.find((t) => t.id === w.typeId)?.name), 0),
  );

export const dayTotals = (entries: NutritionEntry[] = []) => ({
  calories: Math.round(entries.reduce((a, e) => a + e.calories, 0)),
  protein: Math.round(entries.reduce((a, e) => a + e.protein, 0) * 10) / 10,
});
