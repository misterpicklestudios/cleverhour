import { FIRST_DAY, type Day } from "./days";

/** All games that count for the ranking, with the first day they count. Never move a day back. */
export const RANKED = {
  "on-this-day": FIRST_DAY,
  "deep-cut": FIRST_DAY,
  five: FIRST_DAY,
  solitaire: FIRST_DAY,
} satisfies Record<string, Day>;

export type RankedGame = keyof typeof RANKED;
export const rankedOn = (day: Day): RankedGame[] =>
  (Object.keys(RANKED) as RankedGame[]).filter((id) => RANKED[id] <= day);
