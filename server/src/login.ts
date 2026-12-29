import { cleanCode, CODE_LETTERS, showCode } from "../../shared/ranking";
import { clearCache } from "./board";
import { leave } from "./groups";

export interface LoginEnv {
  DB: D1Database;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Id of the app the first testers installed. Its older versions still listen to links with that name. */
  LEGACY_APP_ID?: string;
  /** The newest version for those testers as JSON: app (hash of that id), version, path and sha256. */
  LEGACY_UPDATE?: string;
  /** Only in the test environment. */
  TEST?: string;
  GOOGLE_TOKEN_URL?: string;
}

const WEB = "https://misterpicklestudios.github.io/cleverhour/play/";
const APP = "cleverhour://login";
/** Other apps of the studio that sign in through here. They only learn an id made for that app, nothing about a player. */
const OTHERS: Record<string, string> = {
  binderful: "https://binderful.misterpicklesstudios.workers.dev/",
  chaselist: "https://chaselist.misterpicklesstudios.workers.dev/",
  riproom: "https://misterpicklestudios.github.io/PicklePortfolio/rip/",
};
const isOther = (to: unknown): to is string => typeof to === "string" && Object.hasOwn(OTHERS, to);
const TEN_MINUTES = 600_000;

const text = new TextEncoder();
export const hash = async (value: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(value)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const url64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const from64 = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const random = (bytes = 24) => url64(crypto.getRandomValues(new Uint8Array(bytes)));

export const hasGoogle = (env: LoginEnv) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

export async function newSession(db: D1Database, player: number, now: number): Promise<string> {
  const secret = random();
  await db.prepare(`INSERT INTO sessions (secret_hash, player_id, created_at) VALUES (?, ?, ?)`).bind(await hash(secret), player, now).run();
  return secret;
}

/** A new login code. The previous one stops working. */
export async function newCode(db: D1Database, player: number, now: number): Promise<string> {
  const code = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => CODE_LETTERS[b % 32]).join("");
  await db.batch([
    db.prepare(`DELETE FROM logins WHERE player_id = ? AND provider = 'code'`).bind(player),
    db.prepare(`INSERT INTO logins (provider, subject_hash, player_id, created_at) VALUES ('code', ?, ?, ?)`).bind(await hash(`code:${code}`), player, now),
  ]);
  return showCode(code);
}

export async function playerByCode(db: D1Database, code: unknown): Promise<number | null> {
  if (typeof code !== "string" || code.length > 40) return null;
  return playerBy(db, "code", await hash(`code:${cleanCode(code)}`));
}
const playerBy = async (db: D1Database, provider: string, subject: string) =>
  (await db.prepare(`SELECT player_id FROM logins WHERE provider = ? AND subject_hash = ?`).bind(provider, subject).first<{ player_id: number }>())?.player_id ?? null;

/** The same person on two devices becomes one player. For a game played on both, the first try counts. */
export async function merge(db: D1Database, from: number, into: number) {
  if (from === into) return;
  await db.batch([
    db.prepare(
      `INSERT INTO results (player_id, day, game, score, points, proof, received_at)
       SELECT ?2, day, game, score, points, proof, received_at FROM results WHERE player_id = ?1
       ON CONFLICT DO UPDATE SET score = excluded.score, points = excluded.points, proof = excluded.proof, received_at = excluded.received_at
       WHERE excluded.received_at < results.received_at`,
    ).bind(from, into),
    db.prepare(
      `INSERT INTO runs (player_id, game, day, points, rounds, proof, received_at)
       SELECT ?2, game, day, points, rounds, proof, received_at FROM runs WHERE player_id = ?1
       ON CONFLICT DO UPDATE SET points = excluded.points, rounds = excluded.rounds, proof = excluded.proof, received_at = excluded.received_at
       WHERE excluded.points > runs.points`,
    ).bind(from, into),
    db.prepare(`UPDATE OR IGNORE members SET player_id = ?2 WHERE player_id = ?1`).bind(from, into),
    db.prepare(`UPDATE friend_groups SET owner_id = ?2 WHERE owner_id = ?1`).bind(from, into),
    db.prepare(`UPDATE sessions SET player_id = ?2 WHERE player_id = ?1`).bind(from, into),
    db.prepare(`UPDATE OR IGNORE logins SET player_id = ?2 WHERE player_id = ?1`).bind(from, into),
    ...forget(db, from),
  ]);
  clearCache();
}

/** Everything about a player, for one batch. */
export const forget = (db: D1Database, player: number) => [
  ...leave(db, player, null),
  ...[
    "DELETE FROM runs WHERE player_id = ?1",
    "DELETE FROM results WHERE player_id = ?1",
    "DELETE FROM reports WHERE player_id = ?1 OR reporter_id = ?1",
    "DELETE FROM sessions WHERE player_id = ?1",
    "DELETE FROM logins WHERE player_id = ?1",
    "DELETE FROM players WHERE id = ?1",
  ].map((sql) => db.prepare(sql).bind(player)),
];

const key = (env: LoginEnv) => crypto.subtle.importKey("raw", text.encode(env.GOOGLE_CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** Sends the browser to Google. The challenge makes sure that only the app that started can finish. */
export async function toGoogle(url: URL, env: LoginEnv, now: number): Promise<Response> {
  const challenge = url.searchParams.get("challenge") ?? "";
  const asked = url.searchParams.get("to");
  const to = asked === "app" || asked === "link" || isOther(asked) ? asked : "web";
  if (!hasGoogle(env) || !/^[0-9a-f]{64}$/.test(challenge)) return page("This link does not work", "Go back to Clever Hour and try again.");
  const body = `${challenge}.${to}.${now + TEN_MINUTES}`;
  const state = `${body}.${url64(new Uint8Array(await crypto.subtle.sign("HMAC", await key(env), text.encode(body))))}`;
  const google = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  google.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${url.origin}/v1/login/google/back`,
    response_type: "code",
    // Only "who is this": no name, no address.
    scope: "openid",
    prompt: "select_account",
    state,
  }).toString();
  return Response.redirect(google.toString(), 302);
}

export async function fromGoogle(url: URL, env: LoginEnv, now: number): Promise<Response> {
  const failed = () => page("Signing in did not work", "Go back to Clever Hour and try again.");
  if (!hasGoogle(env)) return failed();
  const [challenge, to, until, signature, more] = (url.searchParams.get("state") ?? "").split(".");
  if (!signature || more !== undefined) return failed();
  let signed = false;
  try {
    signed = await crypto.subtle.verify("HMAC", await key(env), from64(signature), text.encode(`${challenge}.${to}.${until}`));
  } catch { /* not a signature */ }
  if (!signed || Number(until) < now) return failed();
  const code = url.searchParams.get("code");
  if (!code && isOther(to)) return Response.redirect(OTHERS[to], 302);
  if (!code) return page("You are not signed in", "You can close this page and go back to Clever Hour.");

  const answer = await fetch((env.TEST && env.GOOGLE_TOKEN_URL) || "https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${url.origin}/v1/login/google/back`, grant_type: "authorization_code" }),
  });
  if (!answer.ok) {
    console.error("Google refused the code", answer.status, (await answer.text()).slice(0, 300));
    return failed();
  }
  // Straight from Google over a safe connection, so the signature needs no second check.
  const { id_token } = (await answer.json()) as { id_token?: string };
  const claims = JSON.parse(new TextDecoder().decode(from64(id_token?.split(".")[1] ?? "e30"))) as { iss?: string; aud?: string; sub?: string };
  if (!claims.sub || claims.aud !== env.GOOGLE_CLIENT_ID || !/^(https:\/\/)?accounts\.google\.com$/.test(claims.iss ?? "")) return failed();

  const ticket = random();
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM tickets WHERE expires_at < ?`).bind(now),
    env.DB.prepare(`INSERT INTO tickets (code_hash, challenge, subject_hash, expires_at) VALUES (?, ?, ?, ?)`).bind(await hash(ticket), challenge, await hash(`${isOther(to) ? `${to}:` : ""}google:${claims.sub}`), now + TEN_MINUTES),
  ]);
  if (isOther(to)) return Response.redirect(`${OTHERS[to]}#login=${ticket}`, 302);
  if (to === "web") return Response.redirect(`${WEB}#login=${ticket}`, 302);
  return page("You are signed in", "Continue in the app.", `${to === "app" && env.LEGACY_APP_ID ? `${env.LEGACY_APP_ID}://login` : APP}?ticket=${ticket}`);
}

export interface Ticket { subject: string; player: number | null; hash: string }
export async function readTicket(db: D1Database, ticket: unknown, verifier: unknown, now: number): Promise<Ticket | null> {
  if (typeof ticket !== "string" || typeof verifier !== "string" || verifier.length > 100) return null;
  const id = await hash(ticket);
  const row = await db.prepare(`SELECT subject_hash, challenge FROM tickets WHERE code_hash = ? AND expires_at > ?`).bind(id, now).first<{ subject_hash: string; challenge: string }>();
  if (!row || row.challenge !== (await hash(verifier))) return null;
  return { subject: row.subject_hash, player: await playerBy(db, "google", row.subject_hash), hash: id };
}
/** For the servers of the studio's other apps: who is this? The ticket works once. */
export async function whoIs(db: D1Database, body: Record<string, unknown>, now: number): Promise<string | null> {
  const ticket = isOther(body.app) ? await readTicket(db, body.ticket, body.verifier, now) : null;
  if (!ticket) return null;
  const used = await db.prepare(`DELETE FROM tickets WHERE code_hash = ? RETURNING 1`).bind(ticket.hash).first();
  return used ? hash(`for:${body.app}:${ticket.subject}`) : null;
}
export const useTicket = (db: D1Database, ticket: Ticket, player: number, now: number) =>
  db.batch([
    db.prepare(`DELETE FROM tickets WHERE code_hash = ?`).bind(ticket.hash),
    db.prepare(`DELETE FROM logins WHERE player_id = ? AND provider = 'google' AND subject_hash != ?`).bind(player, ticket.subject),
    db.prepare(`INSERT INTO logins (provider, subject_hash, player_id, created_at) VALUES ('google', ?, ?, ?) ON CONFLICT DO NOTHING`).bind(ticket.subject, player, now),
  ]);

const page = (title: string, line: string, open?: string) =>
  new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Clever Hour</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;box-sizing:border-box;background:#ffcf4d;color:#231a12;font:500 18px/1.4 system-ui,sans-serif;text-align:center}h1{margin:0;font-size:32px;line-height:1.1}p{margin:0}a{margin-top:12px;padding:18px 28px;border-radius:32px;background:#231a12;color:#ffcf4d;font-weight:800;text-decoration:none}</style>
<h1>${title}</h1><p>${line}</p>${open ? `<a href="${open}">Open Clever Hour</a><script>location.href=${JSON.stringify(open)}</script>` : ""}</html>`,
    { status: open ? 200 : 400, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" } },
  );
