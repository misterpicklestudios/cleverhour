import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { Day } from "../../../shared/days";
import type { GameId } from "../config/app";
import { dial, gameById } from "../games/registry";
import { checkBadges } from "./badges";
import { loadGroups, openInvite } from "./groups";
import { ApiError, call, sync } from "./ranking";
import { allPlays, getPlay, go, goNext, remember, setLogin, setRanking, store, storePlay, touch } from "./store";

interface Player { id: number; secret: string; name: string; logins: string[] }
type Finished = Player | { needsName: true };

/** What the account screen has to say or ask after coming back from Google. */
export const pending = { ticket: null as string | null, needsName: false, busy: false, problem: "", welcome: false };

let google: boolean | null = null;
/** Signing in with Google only shows when the server can do it. */
export const hasGoogle = () => google === true;
/** The player has something to lose: a finished game, and no way back to it on another phone. Asks again after a week. */
export function shouldOfferSaving(): boolean {
  const { ranking, saveAsked, route } = store;
  const unsafe = ranking.status === "ask" || (ranking.status === "on" && !ranking.logins?.length);
  return (
    google !== null && unsafe && (route.name === "home" || route.name === "ranking") &&
    Date.now() - saveAsked > 7 * 86_400_000 && allPlays().some((p) => p.status === "done")
  );
}

export async function loadOptions() {
  if (google !== null || !store.api) return;
  try {
    google = (await call<{ google: boolean }>("GET", "/options")).google;
    touch();
  } catch { /* asks again next time */ }
}

async function become(player: Player) {
  const code = store.ranking.status === "on" && store.ranking.id === player.id ? store.ranking.code : undefined;
  const { id, secret, name, logins } = player;
  setRanking({ status: "on", id, secret, name, logins, code });
  await restore();
  await sync();
  await loadGroups();
  // Came here through an invite: go on to the group.
  if (store.invite && store.route.name === "account") goNext({ name: "groups" });
}

/** Puts everything this player finished on other devices on this one too. The server has the first try, so that one counts. */
async function restore() {
  const { results, endless } = await call<{ endless: { game: string; points: number; rounds: number }[]; results: { day: Day; game: string; proof: Record<string, unknown>; at: number }[] }>("GET", "/me/results");
  for (const { day, game: id, proof, at } of results) {
    if (!dial.includes(id as GameId)) continue;
    const gameId = id as GameId;
    const game = gameById(gameId);
    const state = gameId === "deep-cut" ? { ...proof, deadline: null } : proof;
    const puzzle = game.load(day);
    if (game.status(puzzle, state) !== "done") continue;
    storePlay({ date: day, gameId, state, status: "done", score: game.score(puzzle, state), mode: "daily", updatedAt: at, sent: true, standing: getPlay(day, gameId)?.standing });
  }
  for (const { game, points, rounds } of endless) {
    if (points > (store.best[game as GameId]?.points ?? 0)) remember("best", { ...store.best, [game]: { points, count: rounds } });
  }
  checkBadges(allPlays());
}

export async function join(name: string) {
  await become(await call<Player>("POST", "/players", { name }));
}

export async function useCode(code: string) {
  await sync();
  const player = await call<Player>("POST", "/login/code", { code });
  await become(player);
  if (store.ranking.status === "on") setRanking({ ...store.ranking, code: code.toUpperCase().trim() });
}

export async function makeCode() {
  const { code } = await call<{ code: string }>("POST", "/me/code", {});
  const me = store.ranking;
  if (me.status === "on") setRanking({ ...me, code, logins: [...new Set([...me.logins ?? [], "code"])] });
}

export async function rename(name: string) {
  const answer = await call<{ name: string }>("PATCH", "/me", { name });
  if (store.ranking.status === "on") setRanking({ ...store.ranking, name: answer.name });
}

/** The nickname or logins may have changed on another device. */
export async function refreshAccount() {
  const me = store.ranking;
  if (me.status !== "on") return;
  try {
    const { id, name, logins } = await call<Omit<Player, "secret">>("GET", "/me");
    if (store.ranking.status !== "on") return;
    // Another device made a new code, or this player became part of another one.
    const code = id === me.id && logins.includes("code") ? store.ranking.code : undefined;
    setRanking({ ...store.ranking, id, name, logins, code });
  } catch { /* offline: what we know is fine */ }
}

export async function signOut() {
  await sync();
  await call("DELETE", "/session");
  for (const play of allPlays()) if (play.standing) storePlay({ ...play, standing: undefined });
  forgetGroups();
  setRanking({ status: "ask" });
}

function forgetGroups() {
  remember("groups", []);
  remember("group", null);
  store.overall = null;
}

export async function deleteAccount() {
  await call("DELETE", "/me");
  for (const play of allPlays()) if (play.sent || play.standing) storePlay({ ...play, sent: undefined, standing: undefined });
  remember("best", Object.fromEntries(Object.entries(store.best).map(([id, best]) => [id, { points: best.points, count: best.count }])));
  remember("dayBest", store.dayBest.map((b) => ({ ...b, sent: undefined })));
  forgetGroups();
  setRanking({ status: "off" });
}

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Opens Google in the browser. The verifier stays here, so only this app can finish. */
export async function startGoogle() {
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)));
  await setLogin(verifier);
  const challenge = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const native = Capacitor.isNativePlatform();
  const url = `${store.api}/v1/login/google?challenge=${challenge}&to=${native ? "link" : "web"}`;
  if (native) window.open(url, "_blank");
  else location.href = url;
}

/** Second half of signing in with Google. A new player also needs a nickname. */
export async function finishGoogle(name?: string) {
  const { ticket } = pending;
  if (!ticket || !store.login) return;
  await sync();
  const answer = await call<Finished>("POST", "/login/google", { ticket, verifier: store.login, name });
  if ("needsName" in answer) {
    pending.needsName = true;
    return;
  }
  Object.assign(pending, { ticket: null, needsName: false, welcome: true });
  await setLogin(null);
  await become(answer);
}

async function comeBack(ticket: string) {
  if (pending.ticket === ticket) return;
  Object.assign(pending, { ticket, needsName: false, busy: true, problem: "", welcome: false });
  if (store.route.name !== "account") go({ name: "account" });
  touch();
  try {
    if (!store.login) throw new ApiError("bad-ticket", 422);
    await finishGoogle();
  } catch (error) {
    pending.ticket = null;
    pending.problem = (error as ApiError).code;
  }
  pending.busy = false;
  touch();
}

export function watchLogin() {
  const read = (url: string) => {
    const invite = url.match(/(?:#join=|:\/\/join\?c=)([\w-]{6,20})/)?.[1];
    if (invite) return openInvite(invite);
    const ticket = url.match(/(?:#login=|[?&]ticket=)([\w-]{20,80})/)?.[1];
    if (ticket) void comeBack(ticket);
  };
  if (Capacitor.isNativePlatform()) {
    void App.addListener("appUrlOpen", ({ url }) => read(url));
    void App.getLaunchUrl().then((launch) => launch && read(launch.url));
  } else if (/^#(login|join)=/.test(location.hash)) {
    const { href } = location;
    history.replaceState(history.state, "", location.pathname);
    read(href);
  }
}
