import type { MoodLevel, MoodLog } from "./types";

export const MOOD_LEVELS: { level: MoodLevel; score: number; color: string }[] = [
  { level: "Heavy", score: 1, color: "#8e83b8" },
  { level: "Low", score: 2, color: "#7fa0c4" },
  { level: "Okay", score: 3, color: "#a8a29a" },
  { level: "Good", score: 4, color: "#86ad83" },
  { level: "Bright", score: 5, color: "#e0a25e" },
];

export const moodScore = (l: MoodLevel) => MOOD_LEVELS.find((m) => m.level === l)!.score;
export const moodColor = (l: MoodLevel) => MOOD_LEVELS.find((m) => m.level === l)!.color;
export const levelForScore = (score: number) =>
  MOOD_LEVELS[Math.min(4, Math.max(0, Math.round(score) - 1))];

const FEELINGS = {
  negative: ["Sad", "Tired", "Stressed", "Anxious", "Frustrated", "Drained", "Lonely", "Overwhelmed"],
  neutral: ["Calm", "Content", "Tired", "Indifferent", "Peaceful", "Distracted", "Restless"],
  positive: ["Happy", "Calm", "Focused", "Grateful", "Motivated", "Content", "Confident", "Excited"],
};

export const feelingsFor = (l: MoodLevel) =>
  l === "Heavy" || l === "Low" ? FEELINGS.negative : l === "Okay" ? FEELINGS.neutral : FEELINGS.positive;

export const FACTORS = [
  "Work",
  "Fitness",
  "Sleep",
  "Health",
  "Family",
  "Friends",
  "Partner",
  "Finances",
  "Routine",
  "Weather",
  "Self-care",
  "Food",
];

export const sortedLogs = (logs: MoodLog[] | undefined) =>
  [...(logs ?? [])].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

export const averageMood = (logs: MoodLog[] | undefined) => {
  if (!logs?.length) return undefined;
  return levelForScore(logs.reduce((a, l) => a + moodScore(l.level), 0) / logs.length);
};
