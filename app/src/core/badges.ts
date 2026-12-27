import { judge, promptsFor } from "../../../shared/deep-cut";
import { solitaireCost } from "../../../shared/solitaire";
import type { GameId } from "../config/app";
import type { IconName } from "../ui/Icon";
import type { Play } from "./db";
import { allPlays, currentStreak, remember, store } from "./store";
import { activeGames } from "../games/registry";

export type BadgeId =
  | "first" | "full" | "week" | "streak3" | "streak7" | "streak30" | "streak100"
  | "exact" | "intergalactic" | "clean" | "high" | "sharp" | "close" | "cleared" | "efficient" | "alone"
  | "infinite" | "marathon" | "allround" | "winner" | "friends";

interface Badge {
  id: BadgeId;
  icon: IconName;
  game?: GameId;
  /** Looks at one finished daily game. */
  play?(play: Play): boolean;
  /** Looks at everything on this device. */
  all?(): boolean;
}

const daily = () => allPlays().filter((p) => p.mode === "daily" && p.status === "done");
/** Days on which every game was finished. */
const fullDays = () => {
  const days = new Map<string, number>();
  for (const { date } of daily()) days.set(date, (days.get(date) ?? 0) + 1);
  return [...days].filter(([day, n]) => n >= activeGames(day).length).length;
};
const streak = (n: number) => () => currentStreak().days >= n;
const best = () => Object.values(store.best).map((b) => b.points);
const answersOf = (p: Play) => (p.state as { answers: string[] }).answers;

export const BADGES: Badge[] = [
  { id: "first", icon: "check", all: () => daily().length > 0 },
  { id: "full", icon: "star", all: () => fullDays() >= 1 },
  { id: "week", icon: "star", all: () => fullDays() >= 7 },
  { id: "streak3", icon: "flame", all: streak(3) },
  { id: "streak7", icon: "flame", all: streak(7) },
  { id: "streak30", icon: "flame", all: streak(30) },
  { id: "streak100", icon: "flame", all: streak(100) },
  { id: "exact", icon: "on-this-day", game: "on-this-day", play: (p) => p.score === 100 },
  { id: "intergalactic", icon: "deep-cut", game: "deep-cut", play: (p) => answersOf(p).some((a, i) => judge(promptsFor(p.date)[i], a)?.tier === 6) },
  { id: "clean", icon: "deep-cut", game: "deep-cut", play: (p) => answersOf(p).every((a, i) => judge(promptsFor(p.date)[i], a)) },
  { id: "high", icon: "launch", game: "deep-cut", play: (p) => (p.score ?? 0) >= 350 },
  { id: "sharp", icon: "five", game: "five", play: (p) => (p.score ?? 0) >= 5 },
  { id: "close", icon: "five", game: "five", play: (p) => p.score === 1 },
  { id: "cleared", icon: "solitaire", game: "solitaire", play: (p) => (p.score ?? 0) > 52 },
  { id: "efficient", icon: "finish", game: "solitaire", play: (p) => (solitaireCost(p.score ?? 0) ?? 999) <= 110 },
  { id: "alone", icon: "hint", game: "solitaire", play: (p) => (p.score ?? 0) > 52 && !(p.state as { log: string[] }).log.some((m) => m === "h" || m === "u") },
  { id: "infinite", icon: "infinite", all: () => best().some((n) => n >= 250) },
  { id: "marathon", icon: "infinite", all: () => best().some((n) => n >= 1000) },
  { id: "allround", icon: "infinite", all: () => best().filter((n) => n > 0).length >= 4 },
  { id: "winner", icon: "ranking", play: (p) => p.standing?.rank === 1 && p.standing.players >= 5 },
  { id: "friends", icon: "people", all: () => store.groups.some((g) => g.members > 1) },
];

/** Gives badges that are earned now. Pass the games that changed; badges are never taken away. */
export function checkBadges(changed: Play[]) {
  const plays = changed.filter((p) => p.mode === "daily" && p.status === "done");
  const earned = BADGES.filter((b) => !store.badges[b.id] && (b.all?.() || plays.some((p) => (!b.game || b.game === p.gameId) && b.play?.(p)))).map((b) => b.id);
  if (!earned.length) return;
  store.fresh = [...store.fresh, ...earned];
  remember("badges", { ...store.badges, ...Object.fromEntries(earned.map((id) => [id, Date.now()])) });
}
