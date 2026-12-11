import type { ISODate, Time, Trip, TripPlan } from "@/lib/types";

export type TravelPrompt = { text: string; date: ISODate; time?: Time; trip: Trip };
export type TravelPromptResult = { plan: Omit<TripPlan, "id" | "tripId">; message: string };

// The single place an LLM trip planner plugs in later: take the prompt and trip, return plans.
// For now it saves the prompt as a quick plan on the chosen day.
export async function handleTravelPrompt({ text, date, time }: TravelPrompt): Promise<TravelPromptResult> {
  return {
    plan: { title: text, date, time, cover: "sunset", notes: "Quick plan from \"I want to...\"" },
    message: "AI Trip Planner hook ready - saved as a quick plan",
  };
}
