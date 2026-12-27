import { addDays, FIRST_DAY, type Day } from "./days";
import type { RankedGame } from "./games";
import { solitaireCost } from "./solitaire";

export type Range = "today" | "week" | "all";
/** Daily adds up points; Infinite takes the best single run. */
export type Mode = "daily" | "infinite";
/** Results that were made offline may arrive until 48 hours after the day has ended in UTC. */
export const LATE_HOURS = 48;

/** Every game gives 0 to 100 points, so all games weigh the same. Changing this needs a migration of stored results. */
export function pointsFor(game: RankedGame, score: number): number {
  switch (game) {
    case "on-this-day":
      return score;
    case "deep-cut":
      // Points come fast at first: 100 gives 50, 300 gives 80, 500 or more gives 100.
      return Math.min(100, Math.round(score <= 100 ? score / 2 : score <= 300 ? 50 + ((score - 100) * 3) / 20 : 80 + (score - 300) / 10));
    case "five":
      // Solved in 1 gives 100, in 6 gives 50.
      return score ? 40 + score * 10 : 0;
    case "solitaire": {
      // Solved: 100 for 100 moves or fewer, one point less for every 2 extra moves, never below 50. Not solved: up to 40.
      const cost = solitaireCost(score);
      return cost === null ? Math.round((score / 52) * 40) : Math.max(50, 100 - Math.ceil(Math.max(0, cost - 100) / 2));
    }
  }
}

export interface Standing {
  /** Players with a better score, plus one. */
  rank: number;
  players: number;
}
export interface BoardRow {
  rank: number;
  id: number;
  name: string;
  points: number;
  /** The exact score, only for one game on one day. In Infinite mode: how many rounds went well. */
  score: number | null;
  /** Points per game, only on the board of all games. */
  parts: Partial<Record<RankedGame, number>>;
}
export interface Board {
  rows: BoardRow[];
  /** Me and the players around me, if I am not in the top. */
  around: BoardRow[];
  me: BoardRow | null;
  players: number;
  /** Members of a group who have not finished anything on this board yet. */
  waiting?: string[];
}

export interface Group {
  id: number;
  name: string;
  /** For the invite link. */
  code: string;
  members: number;
  owner: boolean;
}
export const GROUP_MEMBERS = 100;
export const GROUPS_PER_PLAYER = 20;
export const GROUP_NAME_MAX = 20;

/** Monday of the week of this day, but never before the first day of the app. */
export const weekStart = (day: Day): Day => {
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return monday < FIRST_DAY ? FIRST_DAY : monday;
};

/** Is it, or was it just, this day somewhere in the world? */
export function isActiveDay(day: Day, now: number): boolean {
  const start = Date.parse(`${day}T00:00:00Z`);
  return now >= start - 14 * 3_600_000 && now < start + (24 + LATE_HOURS) * 3_600_000;
}

export const NAME_MIN = 2;
export const NAME_MAX = 16;
export const cleanName = (name: string): string => name.normalize("NFC").replace(/\s+/g, " ").trim();
export const nameFits = (name: string, max = NAME_MAX): boolean => name.length >= NAME_MIN && name.length <= max && /^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(name);

/** Letters and numbers that cannot be confused: no I, L, O or U. */
export const CODE_LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** Accepts small letters, spaces and dashes, and the letters people confuse. */
export const cleanCode = (text: string): string => text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
export const showCode = (code: string): string => code.replace(/(.{4})(?=.)/g, "$1-");
