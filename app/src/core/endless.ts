import type { ComponentChildren } from "preact";
import { endlessPuzzle, runResult, type Run, type RunResult } from "../../../shared/endless";
import { isOver } from "../../../shared/five";
import type { Day } from "../../../shared/days";
import type { GameId } from "../config/app";
import { gameById } from "../games/registry";
import { checkBadges } from "./badges";
import { ApiError, call } from "./ranking";
import { remember, store } from "./store";

/** A run on this device. `live` is the round on screen, in the state of the game itself. */
export interface LiveRun extends Run {
  live?: unknown;
  /** Best score when this run started. */
  toBeat: number;
}
export interface Best {
  points: number;
  count: number;
  rank?: number;
  players?: number;
  /** Older versions kept the proof here. */
  run?: Run;
  sent?: boolean;
}
/** The best run of one day, with the proof for the server. */
export interface DayBest {
  game: GameId;
  day: Day;
  points: number;
  run: Run;
  sent?: boolean;
}

/** What a game screen needs to play one round of a run instead of the puzzle of the day. */
export interface Round {
  puzzle: unknown;
  state: unknown;
  put(state: unknown): void;
  sub: string;
  /** Day the run started. */
  day: string;
  footer: ComponentChildren;
}

/** The finished round in the form the server checks, or undefined while it is still being played. */
function finished(id: GameId, run: LiveRun): unknown {
  if (run.live === undefined) return undefined;
  const puzzle = endlessPuzzle(id, run, run.rounds.length);
  switch (id) {
    case "on-this-day":
      return (run.live as { guess: number }).guess;
    case "five": {
      const { guesses } = run.live as { guesses: string[] };
      return isOver(guesses, puzzle as string) ? guesses : undefined;
    }
    case "solitaire":
      return gameById(id).status(puzzle, run.live) === "done" ? gameById(id).proof(run.live) : undefined;
    default:
      return undefined;
  }
}
/** Deep Cut keeps a whole run in one state; the other games play one round at a time. */
const roundsOf = (id: GameId, run: LiveRun): unknown[] => {
  if (id === "deep-cut") return (run.live as { answers: string[] } | undefined)?.answers ?? run.rounds;
  const last = finished(id, run);
  return last === undefined ? run.rounds : [...run.rounds, last];
};

const results = new WeakMap<object, RunResult>();
export function resultOf(id: GameId, run: LiveRun): RunResult {
  // Playing on in a round does not change the result, so replaying old rounds happens once.
  const key = id === "deep-cut" ? (roundsOf(id, run) as object) : finished(id, run) === undefined ? run.rounds : run;
  let result = results.get(key);
  if (!result) results.set(key, (result = runResult(id, { ...run, rounds: roundsOf(id, run) }) ?? { points: 0, count: 0, left: 0, over: true }));
  return result;
}

const setRun = (id: GameId, run: LiveRun) => remember("runs", { ...store.runs, [id]: run });

export function startRun(id: GameId) {
  const run = store.runs[id];
  if (run && !resultOf(id, run).over) return;
  setRun(id, { seed: crypto.getRandomValues(new Int32Array(1))[0], day: store.today, rounds: [], toBeat: store.best[id]?.points ?? 0 });
}

/** Saves the round on screen. `at` guards against a late save of a round that is already behind us. */
export function putRound(id: GameId, at: { seed: number; index: number }, state: unknown) {
  const run = store.runs[id];
  if (!run || run.seed !== at.seed || run.rounds.length !== at.index) return;
  const next = { ...run, live: state };
  setRun(id, next);
  const { points, count } = resultOf(id, next);
  const { today } = store;
  const mine = store.dayBest.find((b) => b.game === id && b.day === today);
  if (points <= (mine?.points ?? 0)) return;
  const record: DayBest = { game: id, day: today, points, run: { seed: run.seed, day: run.day, rounds: roundsOf(id, next) } };
  // Days that are sent and over are no longer needed here.
  remember("dayBest", [...store.dayBest.filter((b) => b !== mine && (!b.sent || b.day === today)), record]);
  if (points > (store.best[id]?.points ?? 0)) remember("best", { ...store.best, [id]: { points, count } });
  checkBadges([]);
  void sendBest();
}

export function nextRound(id: GameId) {
  const run = store.runs[id];
  const last = run && finished(id, run);
  if (run && last !== undefined) setRun(id, { ...run, rounds: [...run.rounds, last], live: undefined });
}

let busy = false;
/** Sends new records, also those made offline. */
export async function sendBest() {
  if (busy || !store.api || store.ranking.status !== "on") return;
  busy = true;
  try {
    // Records from before the boards per day.
    const old = (Object.entries(store.best) as [GameId, Best][]).filter(([id, b]) => b.run && !b.sent && !store.dayBest.some((d) => d.game === id && d.points >= b.points));
    if (old.length) remember("dayBest", [...store.dayBest, ...old.map(([game, b]) => ({ game, day: store.today, points: b.points, run: b.run! }))]);
    for (const best of store.dayBest) {
      if (best.sent) continue;
      const done = () => remember("dayBest", store.dayBest.map((b) => (b === best ? { ...b, sent: true } : b)));
      try {
        const { rank, players } = await call<{ rank: number; players: number }>("POST", "/endless", { game: best.game, on: best.day, ...best.run });
        done();
        const ever = store.best[best.game];
        if (ever) remember("best", { ...store.best, [best.game]: { points: ever.points, count: ever.count, rank, players } });
      } catch (error) {
        const { status } = error as ApiError;
        if (status !== 400 && status !== 422) break;
        done();
      }
    }
  } finally {
    busy = false;
  }
}
