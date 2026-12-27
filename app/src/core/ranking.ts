import { t } from "../i18n/en";
import { isActiveDay, type Board, type Mode, type Range, type Standing } from "../../../shared/ranking";
import { localDay, type Day } from "../../../shared/days";
import type { GameId } from "../config/app";
import { gameById } from "../games/registry";
import { checkBadges } from "./badges";
import { sendBest } from "./endless";
import { allPlays, getPlay, onFinished, setRanking, store, storePlay } from "./store";

export class ApiError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

/** What to tell the player when the server says no. */
export const messageOf = (error: unknown): string => t.ranking.errors[(error as { code?: string })?.code ?? ""] ?? t.ranking.errors.server;

export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!store.api) throw new ApiError("no-server", 0);
  const me = store.ranking;
  let answer: Response;
  try {
    answer = await fetch(`${store.api}/v1${path}`, {
      method,
      headers: me.status === "on" ? { authorization: `Bearer ${me.id}.${me.secret}` } : {},
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout?.(15_000),
    });
  } catch {
    throw new ApiError("offline", 0);
  }
  const data = await answer.json().catch(() => ({ error: "server" }));
  if (answer.ok) return data as T;
  // The player was deleted elsewhere: ask again instead of failing forever.
  if (answer.status === 401 && me.status === "on") setRanking({ status: "ask" });
  throw new ApiError(data.error ?? "server", answer.status);
}

export const report = (id: number) => call("POST", "/reports", { id });
export const loadBoard = (mode: Mode, game: GameId | "all", range: Range, group: number | null) =>
  call<Board>("GET", `/board?mode=${mode}&game=${game}&range=${range}&day=${localDay(new Date())}${group === null ? "" : `&group=${group}`}`);

interface Places { standings: Record<string, Standing>; overall: { rank: number; players: number } | null }

function keep(day: Day, { standings, overall }: Places) {
  if (overall) store.overall = { day, ...overall };
  for (const [id, standing] of Object.entries(standings)) {
    const play = getPlay(day, id as GameId);
    if (!play) continue;
    storePlay({ ...play, standing });
    checkBadges([{ ...play, standing }]);
  }
}

let busy = false;
/** Sends everything that is still waiting on this device. */
export async function sync() {
  if (busy || !store.api || store.ranking.status !== "on") return;
  busy = true;
  try {
    const waiting = allPlays().filter((p) => p.status === "done" && p.mode === "daily" && !p.sent && isActiveDay(p.date, Date.now()));
    for (const play of waiting) {
      try {
        const places = await call<Places>("POST", "/results", {
          day: play.date,
          game: play.gameId,
          proof: gameById(play.gameId).proof(play.state),
        });
        storePlay({ ...getPlay(play.date, play.gameId)!, sent: true });
        keep(play.date, places);
      } catch (error) {
        // Refused for good: do not try again. Otherwise the result waits for a better moment.
        const { status } = error as ApiError;
        if (status === 409 || status === 422 || status === 400) storePlay({ ...play, sent: true });
        else break;
      }
    }
  } finally {
    busy = false;
  }
  await sendBest();
}

/** Fresh places for a day, because other players keep playing. */
export async function refresh(day: Day) {
  if (!store.api || store.ranking.status !== "on" || !allPlays().some((p) => p.date === day && p.sent)) return;
  try {
    keep(day, await call<Places>("GET", `/standings?day=${day}`));
  } catch { /* keep the last known places */ }
}

export function watchRanking() {
  onFinished((play) => {
    checkBadges([play]);
    void sync();
  });
  addEventListener("online", () => void sync());
  document.addEventListener("visibilitychange", () => document.hidden || void sync());
  void sync();
}
