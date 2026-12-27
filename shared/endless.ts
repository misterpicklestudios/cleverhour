import cuts from "./data/deep-cut.json";
import facts from "./data/on-this-day.json";
import seeds from "./data/solitaire-seeds.json";
import words from "./data/five-solutions.json";
import { addDays, dayIndex, type Day } from "./days";
import { judge, promptsFor, type Prompt } from "./deep-cut";
import { fiveScore, isAllowed, isOver, isSolved } from "./five";
import type { RankedGame } from "./games";
import { FIRST_YEAR, yearScore, type Story } from "./on-this-day";
import { pointsFor } from "./ranking";
import { isWon, newGame, solitaireScore, step } from "./solitaire";

/**
 * Infinite mode: one round after another until the run ends. The seed and the day decide the order of the puzzles,
 * so the server can play a run again. Puzzles that the daily set needs soon are left out.
 */
export interface Run {
  seed: number;
  day: Day;
  /** What the player did, one entry per finished round. */
  rounds: unknown[];
}
export interface RunResult {
  points: number;
  /** Rounds that went well: events, launches, words or deals. */
  count: number;
  /** What is left: years for On This Day, misses for Deep Cut. */
  left: number;
  over: boolean;
}

export const YEARS = 200;
export const EXACT_BONUS = 20;
export const MISSES = 3;
export const MAX_ROUNDS: Record<RankedGame, number> = { "on-this-day": 1000, "deep-cut": 1000, five: 1000, solitaire: 100 };

export interface Fact extends Story { date: string }

const all: Fact[] = Object.entries(facts as unknown as Record<string, Story>).flatMap(([date, story]) =>
  story.more
    .filter(([year, text, source]) => /^\d{4}$/.test(year) && Number(year) >= FIRST_YEAR && source !== story.s && !/\b(1[5-9]|20)\d\d\b/.test(text))
    .map(([year, text, source]) => ({ date, y: Number(year), t: text, s: source, more: [] })),
);
const soon = <T>(day: Day, count: number, list: readonly T[]) => new Set(Array.from({ length: count }, (_, i) => list[dayIndex(addDays(day, i), list.length)]));

function pool(game: RankedGame, day: Day): readonly unknown[] {
  switch (game) {
    case "on-this-day":
      return all.filter((fact) => fact.y < Number(day.slice(0, 4)));
    case "deep-cut": {
      const next = new Set(Array.from({ length: 14 }, (_, i) => promptsFor(addDays(day, i))).flat());
      return (cuts.prompts as unknown as Prompt[]).filter((prompt) => !next.has(prompt));
    }
    case "five": {
      const next = soon(day, 60, words);
      return words.filter((word) => !next.has(word));
    }
    case "solitaire": {
      const next = soon(day, 60, seeds);
      return seeds.filter((seed) => !next.has(seed));
    }
  }
}

function shuffle(list: readonly unknown[], seed: number): unknown[] {
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = random() % (i + 1);
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

const orders = new Map<string, unknown[]>();
interface Puzzles { "on-this-day": Fact; "deep-cut": Prompt; five: string; solitaire: number }

/** Puzzle number `index` of a run. Nothing comes back before everything has been used. */
export function endlessPuzzle<G extends RankedGame>(game: G, run: Pick<Run, "seed" | "day">, index: number): Puzzles[G] {
  const key = (turn: number) => `${game}/${run.day}/${run.seed}/${turn}`;
  let order = orders.get(key(0));
  if (!order) orders.set(key(0), (order = shuffle(pool(game, run.day), run.seed)));
  const turn = Math.floor(index / order.length);
  if (turn && !orders.has(key(turn))) orders.set(key(turn), shuffle(order, run.seed + turn));
  if (orders.size > 40) for (const old of [...orders.keys()].slice(0, 20)) if (old !== key(0) && old !== key(turn)) orders.delete(old);
  return (orders.get(key(turn)) ?? order)[index % order.length] as Puzzles[G];
}

/** Plays a run again. Returns null when something in it cannot be real. */
export function runResult(game: RankedGame, run: Run): RunResult | null {
  if (run.rounds.length > MAX_ROUNDS[game]) return null;
  const result: RunResult = { points: 0, count: 0, left: game === "on-this-day" ? YEARS : game === "deep-cut" ? MISSES : 1, over: false };
  for (const [i, round] of run.rounds.entries()) {
    if (result.over) return null;
    const good = playRound(game, run, i, round, result);
    if (good === null) return null;
    if (good) result.count++;
    result.over = result.left <= 0;
  }
  return result;
}

function playRound(game: RankedGame, run: Run, i: number, round: unknown, result: RunResult): boolean | null {
  switch (game) {
    case "on-this-day": {
      if (!Number.isInteger(round) || (round as number) < FIRST_YEAR || (round as number) >= Number(run.day.slice(0, 4))) return null;
      const off = Math.abs((round as number) - endlessPuzzle(game, run, i).y);
      result.left = off ? Math.max(0, result.left - off) : result.left + EXACT_BONUS;
      result.points += yearScore(off, 0);
      return result.left > 0;
    }
    case "deep-cut": {
      if (typeof round !== "string" || round.length > 60) return null;
      const verdict = judge(endlessPuzzle(game, run, i), round);
      if (!verdict) result.left--;
      result.points += verdict?.points ?? 0;
      return !!verdict;
    }
    case "five": {
      const answer = endlessPuzzle(game, run, i);
      if (!Array.isArray(round) || !round.length || round.length > 6 || !round.every((g) => typeof g === "string" && isAllowed(g))) return null;
      if (!isOver(round, answer) || round.slice(0, -1).includes(answer)) return null;
      result.points += pointsFor(game, fiveScore(round, answer));
      if (!isSolved(round, answer)) result.left = 0;
      return isSolved(round, answer);
    }
    case "solitaire": {
      const score = dealScore(endlessPuzzle(game, run, i), round);
      if (score === null) return null;
      result.points += pointsFor(game, score);
      if (score <= 52) result.left = 0;
      return score > 52;
    }
  }
}

/** Score of a finished Solitaire deal, or null if it cannot be real. */
export function dealScore(seed: number, proof: unknown): number | null {
  if (typeof proof !== "object" || proof === null) return null;
  const { log, ms, quit } = proof as Record<string, unknown>;
  if (!Array.isArray(log) || log.length > 5000 || typeof ms !== "number" || !Number.isFinite(ms) || ms < 0 || typeof quit !== "boolean") return null;
  let game = newGame(seed);
  for (const entry of log) {
    const next = typeof entry === "string" && entry.length <= 8 ? step(game, entry) : null;
    if (!next) return null;
    game = next;
  }
  // Nobody makes ten moves a second for a whole game.
  if (!(isWon(game.table) || quit) || ms < game.moves * 60) return null;
  return solitaireScore(game, ms);
}
