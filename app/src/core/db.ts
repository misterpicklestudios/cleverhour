import type { Day } from "../../../shared/days";
import type { Group, Standing } from "../../../shared/ranking";
import type { BadgeId } from "./badges";
import type { Best, DayBest, LiveRun } from "./endless";
import type { GameId } from "../config/app";

/** Bump when stored data changes shape, and add a step to `migrate`. Never delete user data there. */
const DB_VERSION = 1;

export interface Play {
  date: Day;
  gameId: GameId;
  state: unknown;
  status: "playing" | "done";
  score: number | null;
  /** Archive games never count toward the streak or the ranking. */
  mode: "daily" | "archive";
  updatedAt: number;
  /** The server has seen this result, or refused it for good. */
  sent?: boolean;
  /** Last known place in the ranking. */
  standing?: Standing;
}

export interface Settings {
  theme: "system" | "light" | "dark";
  vibration: boolean;
  /** "system" follows the phone setting for less motion. */
  motion: "system" | "on" | "off";
}

/** "ask" until the player has chosen. The secret proves who sends a result. */
export type Ranking = { status: "ask" } | { status: "off" } | {
  status: "on";
  id: number;
  secret: string;
  name: string;
  /** Ways back to this player: "google", "code". */
  logins?: string[];
  /** The login code, on the device that made or used it. */
  code?: string;
};

export interface Meta {
  settings: Settings;
  /** Game on screen, so a game that was open at midnight can still be finished. */
  open: { date: Day; gameId: GameId } | null;
  helpSeen: GameId[];
  ranking: Ranking;
  /** Address of the ranking server, as last given by the website. */
  api: string | null;
  /** Kept while the player is away at Google. */
  login: string | null;
  /** When the player last said "not now" to saving online. */
  saveAsked: number;
  /** Infinite mode: the run in progress and the best score, per game. */
  runs: Partial<Record<GameId, LiveRun>>;
  best: Partial<Record<GameId, Best>>;
  /** Best runs per day that still have to reach the server, and those of today. */
  dayBest: DayBest[];
  groups: Group[];
  /** Group shown in the ranking, or null for everyone. */
  group: number | null;
  /** Code of an invite that waits for an answer. */
  invite: string | null;
  /** When each badge was earned. */
  badges: Partial<Record<BadgeId, number>>;
}

function migrate(db: IDBDatabase, from: number) {
  if (from < 1) {
    db.createObjectStore("plays", { keyPath: ["date", "gameId"] });
    db.createObjectStore("meta");
  }
}

const settle = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

let db: IDBDatabase | null = null;

export async function openDb(): Promise<{ plays: Play[]; meta: Partial<Meta> }> {
  const request = indexedDB.open("clever-hour", DB_VERSION);
  request.onupgradeneeded = (event) => migrate(request.result, event.oldVersion);
  db = await settle(request);
  const tx = db.transaction(["plays", "meta"]);
  const metaStore = tx.objectStore("meta");
  const [plays, keys, values] = await Promise.all([
    settle(tx.objectStore("plays").getAll() as IDBRequest<Play[]>),
    settle(metaStore.getAllKeys()),
    settle(metaStore.getAll()),
  ]);
  return { plays, meta: Object.fromEntries(keys.map((key, i) => [key, values[i]])) };
}

export function savePlay(play: Play): void {
  db?.transaction("plays", "readwrite").objectStore("plays").put(play);
}

export function saveMeta<K extends keyof Meta>(key: K, value: Meta[K]): Promise<void> {
  return new Promise((done) => {
    if (!db) return done();
    const tx = db.transaction("meta", "readwrite");
    tx.oncomplete = tx.onerror = tx.onabort = () => done();
    tx.objectStore("meta").put(value, key);
  });
}

/** Fills an empty app with the progress of another one. Never overwrites a game that is here already. */
export async function importAll({ plays, meta }: { plays: Play[]; meta: Partial<Meta> }): Promise<void> {
  const here = await openDb();
  if (here.plays.length || here.meta.ranking) return;
  const tx = db!.transaction(["plays", "meta"], "readwrite");
  for (const play of plays) tx.objectStore("plays").put(play);
  for (const [key, value] of Object.entries(meta)) if (key !== "api" && key !== "login") tx.objectStore("meta").put(value, key);
  await new Promise<void>((done, fail) => {
    tx.oncomplete = () => done();
    tx.onerror = () => fail(tx.error);
  });
}
