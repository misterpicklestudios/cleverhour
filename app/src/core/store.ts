import { useLayoutEffect, useReducer } from "preact/hooks";
import { addDays, localDay, type Day } from "../../../shared/days";
import { streak } from "../../../shared/streak";
import type { GameId } from "../config/app";
import { activeGames, gameById } from "../games/registry";
import type { BadgeId } from "./badges";
import { openDb, saveMeta, savePlay, type Meta, type Play, type Ranking, type Settings } from "./db";

export type Route =
  | { name: "home" }
  | { name: "game"; gameId: GameId; date: Day }
  | { name: "ranking"; board?: "daily" | "infinite" | "group" }
  | { name: "account" }
  | { name: "infinite" }
  | { name: "run"; gameId: GameId }
  | { name: "groups" }
  | { name: "badges" }
  | { name: "settings" }
  | { name: "credits" };

const key = (date: Day, gameId: GameId) => `${date}/${gameId}`;

const listeners = new Set<() => void>();
const plays = new Map<string, Play>();

export interface Update {
  version: string;
  /** Download link, for when the app cannot fetch the update itself. */
  apk: string;
  state: "loading" | "ready" | "failed";
}

export const store = {
  ready: false,
  canSave: true,
  today: localDay(new Date()),
  route: { name: "home" } as Route,
  settings: { theme: "system", vibration: true, motion: "system" } as Settings,
  helpSeen: [] as GameId[],
  ranking: { status: "ask" } as Ranking,
  login: null as string | null,
  saveAsked: 0,
  runs: {} as Meta["runs"],
  best: {} as Meta["best"],
  dayBest: [] as Meta["dayBest"],
  groups: [] as Meta["groups"],
  group: null as Meta["group"],
  invite: null as Meta["invite"],
  badges: {} as Meta["badges"],
  /** Badges to celebrate now. */
  fresh: [] as BadgeId[],
  /** My place over all games. */
  overall: null as { day: Day; rank: number; players: number } | null,
  api: (import.meta.env.VITE_API ?? null) as string | null,
  /** A newer version of the Android app. */
  update: null as Update | null,
};

const changed = () => listeners.forEach((listener) => listener());
export const touch = changed;

export function useStore() {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // Layout effect: subscribes before the first paint, so a fast database never goes unnoticed.
  useLayoutEffect(() => {
    const listener = () => redraw(undefined as never);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);
  return store;
}

export async function start() {
  let open: Meta["open"] = null;
  try {
    const saved = await openDb();
    saved.plays.forEach((play) => plays.set(key(play.date, play.gameId), play));
    Object.assign(store.settings, saved.meta.settings);
    store.helpSeen = saved.meta.helpSeen ?? [];
    store.ranking = saved.meta.ranking ?? store.ranking;
    store.api ??= saved.meta.api ?? null;
    store.login = saved.meta.login ?? null;
    store.saveAsked = saved.meta.saveAsked ?? 0;
    store.runs = saved.meta.runs ?? {};
    store.best = saved.meta.best ?? {};
    store.dayBest = saved.meta.dayBest ?? [];
    store.groups = saved.meta.groups ?? [];
    store.group = saved.meta.group ?? null;
    store.invite = saved.meta.invite ?? null;
    store.badges = saved.meta.badges ?? {};
    open = saved.meta.open ?? null;
  } catch (error) {
    console.error(error);
    store.canSave = false;
  }
  store.ready = true;
  history.replaceState({ name: "home" }, "");
  // The day changed while a game was open and Android closed the app: let the player finish it.
  if (open && open.date === addDays(store.today, -1) && getPlay(open.date, open.gameId)?.status === "playing")
    go({ name: "game", ...open });
  changed();
}

/** Called often. Moves the app to the new day; an open game keeps its own date. */
export function checkDay() {
  const now = localDay(new Date());
  if (now !== store.today) {
    store.today = now;
    changed();
  }
}

export const getPlay = (date: Day, gameId: GameId) => plays.get(key(date, gameId));

export function putState(date: Day, gameId: GameId, state: unknown) {
  const game = gameById(gameId);
  const puzzle = game.load(date);
  const done = game.status(puzzle, state) === "done";
  const play: Play = {
    date,
    gameId,
    state,
    status: done ? "done" : "playing",
    score: done ? game.score(puzzle, state) : null,
    mode: getPlay(date, gameId)?.mode ?? (date === store.today ? "daily" : "archive"),
    updatedAt: Date.now(),
  };
  storePlay(play);
  if (done) finished.forEach((listener) => listener(play));
}

const finished = new Set<(play: Play) => void>();
/** Runs after every game that is finished. */
export const onFinished = (listener: (play: Play) => void) => void finished.add(listener);

export function storePlay(play: Play) {
  plays.set(key(play.date, play.gameId), play);
  savePlay(play);
  changed();
}
export const allPlays = () => [...plays.values()];

type Kept = "runs" | "best" | "dayBest" | "groups" | "group" | "invite" | "badges";
/** Changes a value and saves it. */
export function remember<K extends Kept>(key: K, value: Meta[K]) {
  (store as unknown as Meta)[key] = value;
  void saveMeta(key, value);
  changed();
}

export function setRanking(ranking: Ranking) {
  store.ranking = ranking;
  saveMeta("ranking", ranking);
  changed();
}

export async function setLogin(login: string | null) {
  store.login = login;
  await saveMeta("login", login);
}

export function notNow() {
  store.saveAsked = Date.now();
  void saveMeta("saveAsked", store.saveAsked);
  changed();
}

export function setApi(api: string | null) {
  if (api === store.api) return;
  store.api = api;
  saveMeta("api", api);
  changed();
}

/** Tabs replace each other, so "back" always leads to the dial. */
export function openTab(name: "home" | "infinite" | "ranking" | "settings") {
  if (store.route.name === name) return;
  if (name === "home") history.back();
  else if (store.route.name === "home") go({ name });
  else goNext({ name });
}

export function currentStreak(): { days: number; full: boolean } {
  const finished = [...plays.values()].filter((p) => p.mode === "daily" && p.status === "done");
  return {
    days: streak(new Set(finished.map((p) => p.date)), store.today),
    full: activeGames(store.today).every((g) => getPlay(store.today, g.id)?.status === "done"),
  };
}

export function setSettings(change: Partial<Settings>) {
  store.settings = { ...store.settings, ...change };
  saveMeta("settings", store.settings);
  changed();
}

export function markHelpSeen(gameId: GameId) {
  if (store.helpSeen.includes(gameId)) return;
  store.helpSeen = [...store.helpSeen, gameId];
  saveMeta("helpSeen", store.helpSeen);
  changed();
}

type Traveler = (to: Route, back: boolean, update: () => void) => void;
let travel: Traveler = (_to, _back, update) => update();
/** Lets the screens animate; see travel.ts. */
export const setTraveler = (traveler: Traveler) => void (travel = traveler);

const show = (route: Route) => {
  store.route = route;
  saveMeta("open", route.name === "game" ? { date: route.date, gameId: route.gameId } : null);
  scrollTo(0, 0);
  changed();
};

export function go(route: Route) {
  history.pushState(route, "");
  travel(route, false, () => show(route));
}

/** From one game straight to the next, so that "back" still leads home. */
export function goNext(route: Route) {
  history.replaceState(route, "");
  travel(route, false, () => show(route));
}

/** The game to offer next today: one in progress first, then a new one. */
export function nextGame() {
  const games = activeGames(store.today);
  const status = (id: GameId) => getPlay(store.today, id)?.status;
  return games.find((g) => status(g.id) === "playing") ?? games.find((g) => !status(g.id));
}

export const back = () => history.back();

addEventListener("popstate", (event) => {
  const route = (event.state as Route) ?? { name: "home" };
  // Swiping back on an iPhone already shows the way back.
  if ((event as { hasUAVisualTransition?: boolean }).hasUAVisualTransition) show(route);
  else travel(route, true, () => show(route));
});
