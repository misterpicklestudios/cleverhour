import data from "./data/on-this-day.json";
import type { Day } from "./days";

export interface Story {
  y: number;
  t: string;
  /** Title of the Wikipedia article. */
  s: string;
  /** Year, text, article. */
  more: [string, string, string][];
}

const stories = data as unknown as Record<string, Story>;

export const FIRST_YEAR = 1600;
export const storyFor = (day: Day): Story | null => stories[day.slice(5)] ?? null;
export const sourceUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`;

/** 100 for the exact year, then fewer points the further away the guess is. */
export const yearScore = (guess: number, year: number): number => Math.round(100 * Math.exp(-Math.abs(guess - year) / 30));
