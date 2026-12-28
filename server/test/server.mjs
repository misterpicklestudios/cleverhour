// Starts the test environment on this computer and simulates players. Usage: npm test
import { spawn, execSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const store = mkdtempSync(join(tmpdir(), "clever-hour-"));
const quiet = { env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" }, stdio: "pipe" };
execSync(`npx wrangler d1 migrations apply DB --env test --local --persist-to ${store}`, quiet);
const server = spawn("npx", ["wrangler", "dev", "--env", "test", "--port", "8791", "--persist-to", store], { ...quiet, detached: true });
// Stands in for Google: the code is the account.
const google = createServer((request, response) => {
  let body = "";
  request.on("data", (d) => (body += d)).on("end", () => {
    const form = new URLSearchParams(body);
    if (form.get("code") === "bad") return response.writeHead(400).end("{}");
    const claims = { iss: "https://accounts.google.com", aud: form.get("code") === "other-app" ? "someone-else" : form.get("client_id"), sub: form.get("code") };
    response.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` }));
  });
}).listen(8799, "127.0.0.1");
let log = "";
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));

const read = (p) => JSON.parse(readFileSync(new URL(`../../shared/data/${p}.json`, import.meta.url)));
const words = read("five-solutions"), cuts = read("deep-cut"), facts = read("on-this-day");
const FIRST = Date.UTC(2026, 11, 27);
const dayAt = (n) => new Date(FIRST + n * 864e5).toISOString().slice(0, 10);
const noon = (n) => FIRST + n * 864e5 + 12 * 36e5;
let clock = noon(0);
let failed = 0;
const check = (name, good, more = "") => { console.log(good ? "PASS" : "FAIL", name, good ? "" : more); if (!good) failed++; };
const call = async (method, path, body, player) => {
  const r = await fetch(`http://127.0.0.1:8791/v1${path}`, { method, body: body && JSON.stringify(body), headers: { "x-now": String(clock), ...(player ? { authorization: `Bearer ${player.id}.${player.secret}` } : {}) } });
  return { status: r.status, ...(await r.json()) };
};

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch("http://127.0.0.1:8791/v1/health")).ok) break; } catch { /* starting */ }
    if (i > 120) throw new Error(`Server did not start\n${log}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const first = await call("GET", `/update?app=${createHash("sha256").update("test.first.app").digest("hex")}`);
  check("an app with the first id gets its update", first.status === 200 && first.version === "9.9.9" && first.apk.endsWith("/u/test.apk") && !("app" in first) && !("path" in first), JSON.stringify(first));
  check("nobody else learns of that update", (await call("GET", "/update")).status === 404 && (await call("GET", "/update?app=x")).status === 404);
  const join = async (name) => call("POST", "/players", { name });
  const ann = await join("Ann"), bob = await join("Bob B."), cat = await join("Zoë");
  check("players join", ann.status === 201 && cat.name === "Zoë");
  for (const bad of ["x", "a very long nickname", "f u c k", "<b>hi</b>", "", 5]) check(`name refused: ${bad}`, (await join(bad)).status === 422);

  const word = words[0], others = words.filter((w) => w !== word);
  const five = (n) => ({ guesses: [...others.slice(0, n - 1), word] });
  const send = (player, game, proof, day = 0) => call("POST", "/results", { day: dayAt(day), game, proof }, player);

  let r = await send(ann, "five", five(3));
  check("one player", r.standings.five.rank === 1 && r.standings.five.players === 1, JSON.stringify(r));
  r = await send(bob, "five", five(3));
  check("a tie shares the place", r.standings.five.rank === 1 && r.standings.five.players === 2);
  r = await send(cat, "five", { guesses: others.slice(0, 6) });
  check("not solved comes last", r.standings.five.rank === 3);
  r = await send(ann, "five", five(1));
  check("only the first attempt counts", (await call("GET", `/board?game=five&range=today&day=${dayAt(0)}`)).rows[0].score === 4, JSON.stringify(r));
  check("wrong secret", (await call("POST", "/results", { day: dayAt(0), game: "five", proof: five(2) }, { ...ann, secret: "x".repeat(32) })).status === 401);

  check("unfinished Five", (await send(ann, "five", { guesses: others.slice(0, 2) }, 1)).status === 422);
  check("word outside the list", (await send(ann, "five", { guesses: ["zzzzz", words[1]] }, 1)).status === 422);
  check("day in the future", (await send(ann, "five", { guesses: [words[5]] }, 5)).status === 409);
  check("tomorrow already runs somewhere", (await send(ann, "five", { guesses: [words[1]] }, 1)).status === 200);
  check("bad day", (await call("POST", "/results", { day: "2026-02-31", game: "five", proof: {} }, ann)).status === 400);
  check("year outside the slider", (await send(ann, "on-this-day", { guess: 2300 })).status === 422);

  const fact = facts["12-27"].y;
  r = await send(bob, "on-this-day", { guess: fact });
  const prompts = cuts.days[0].map((i) => cuts.prompts[i]);
  const rarest = prompts.map((p) => p.a[p.a.length - 1][0].split("|")[0]);
  await send(bob, "deep-cut", { answers: rarest });
  await send(ann, "deep-cut", { answers: rarest.map((a, i) => (i ? "" : a)) });
  check("missing answers", (await send(cat, "deep-cut", { answers: ["x"] })).status === 422);

  // A real solution for Solitaire, through the solver's moves.
  const line = gunzipSync(readFileSync(new URL("../../content/sources/solitaire-solutions.txt.gz", import.meta.url))).toString().split("\n")[0].trim().split(" ");
  const solved = await solve(line);
  check("impossibly fast", (await send(bob, "solitaire", { log: solved, ms: 900, quit: false })).status === 422);
  check("illegal move", (await send(bob, "solitaire", { log: ["w:f"], ms: 9e4, quit: true })).status === 422);
  check("not finished", (await send(bob, "solitaire", { log: ["d"], ms: 9e4, quit: false })).status === 422);
  r = await send(bob, "solitaire", { log: solved, ms: 240_000, quit: false });
  check("solved Solitaire", r.standings?.solitaire?.rank === 1, JSON.stringify(r).slice(0, 200));

  let b = await call("GET", `/board?game=all&range=today&day=${dayAt(0)}`, null, ann);
  const curve = (x) => Math.min(100, Math.round(x <= 100 ? x / 2 : x <= 300 ? 50 + ((x - 100) * 3) / 20 : 80 + (x - 300) / 10));
  const cut = (n) => curve(prompts.slice(0, n).reduce((sum, p) => sum + [10, 25, 40, 60, 80, 100][p.a.at(-1)[1] - 1], 0));
  const cost = solved.filter((m) => m !== "u").length;
  const cards = Math.max(50, 100 - Math.ceil(Math.max(0, cost - 100) / 2));
  check("all games: the points added up", b.rows[0].name === "Bob B." && b.rows[0].points === 80 + 100 + cut(7) + cards && b.me.points === 80 + cut(1) && b.rows[0].parts.solitaire === cards && b.rows[2].points === 0, JSON.stringify(b));
  b = await call("GET", `/board?game=five&range=today&day=${dayAt(0)}`);
  check("board of one game, without joining", b.players === 3 && b.me === null && b.rows[0].score === 4 && b.rows[0].points === 80 && b.rows[2].score === 0 && b.rows[1].rank === 1 && b.rows[2].rank === 3, JSON.stringify(b));

  // More than 100 players: top 100 plus me and my neighbors.
  const crowd = [];
  for (let i = 0; i < 130; i++) crowd.push(await join(`Bot ${i}`));
  const guess = (i) => (fact - i >= 1600 ? fact - i : fact + i);
  await Promise.all(crowd.map((p, i) => send(p, "on-this-day", { guess: guess(i) })));
  b = await call("GET", `/board?game=on-this-day&range=today&day=${dayAt(0)}`, null, crowd[125]);
  check("top 100 plus the players around me", b.rows.length === 100 && b.players === 131 && b.around.some((x) => x.id === crowd[125].id) && b.around.length <= 7 && b.me.id === crowd[125].id, JSON.stringify(b.around));
  r = await call("GET", `/standings?day=${dayAt(0)}`, null, crowd[0]);
  check("place in a crowd", r.standings["on-this-day"].rank === 1 && r.standings["on-this-day"].players === 131, JSON.stringify(r));

  // A week: Ann plays Monday to Wednesday, Bob only Monday.
  clock = noon(1); await send(bob, "five", { guesses: [words[40], words[1]] }, 1);
  clock = noon(2); await send(ann, "five", { guesses: [words[2]] }, 2);
  clock = noon(3); await send(ann, "five", { guesses: [words[3]] }, 3);
  b = await call("GET", `/board?game=five&range=week&day=${dayAt(3)}`, null, bob);
  const row = (name) => b.rows.find((x) => x.name === name);
  // Day 0 is a Sunday, so the week starts on day 1. Ann: 3 times solved in 1. Bob: once in 2.
  check("a week adds up from Monday", row("Ann").points === 300 && row("Bob B.").points === 90, JSON.stringify(b.rows));
  b = await call("GET", `/board?game=five&range=all&day=${dayAt(3)}`, null, bob);
  check("all time adds up everything", row("Ann").points === 380 && row("Bob B.").points === 170, JSON.stringify(b.rows));
  clock = noon(0);
  b = await call("GET", `/board?game=five&range=week&day=${dayAt(0)}`, null, bob);
  check("first week starts on the first day", row("Ann").points === 80 && b.rows[0].rank === 1);

  clock = FIRST + 3 * 864e5 - 1000;
  check("late result within 48 hours", (await send(cat, "on-this-day", { guess: 1700 })).status === 200);
  clock = FIRST + 3 * 864e5 + 1000;
  check("too late", (await send(cat, "deep-cut", { answers: rarest })).status === 409);

  // Signing in: the same person on a second device.
  clock = noon(5);
  check("name is taken", (await join("ANN")).status === 409);
  const { code } = await call("POST", "/me/code", {}, ann);
  check("login code", /^(\w{4}-){3}\w{4}$/.test(code), code);
  const two = await join("Ann phone 2");
  await send(two, "five", { guesses: [others[0], words[5]] }, 5);
  clock += 1000;
  await send(ann, "five", { guesses: [words[5]] }, 5);
  await send(two, "on-this-day", { guess: 1900 }, 5);
  check("wrong code", (await call("POST", "/login/code", { code: "0000-0000-0000-0000" })).status === 422);
  const again = await call("POST", "/login/code", { code: code.toLowerCase().replaceAll("-", " ") }, two);
  check("sign in with the code", again.id === ann.id && again.name === "Ann" && again.logins.includes("code"), JSON.stringify(again));
  b = await call("GET", `/board?game=all&range=today&day=${dayAt(5)}`, null, again);
  check("two players become one, the first try counts", b.players === 1 && b.rows[0].parts.five === 90 && "on-this-day" in b.rows[0].parts, JSON.stringify(b.rows));
  check("both devices stay signed in", (await call("GET", "/me", null, ann)).id === ann.id && (await call("GET", "/me", null, two)).id === ann.id);
  const mine = (await call("GET", "/me/results", null, again)).results;
  check("results for a new device", mine.length === 7 && mine[0].proof.guess === 1900 || mine[0].proof.guesses, JSON.stringify(mine).slice(0, 300));
  await call("DELETE", "/session", null, again);
  check("sign out only this device", (await call("GET", "/me", null, again)).status === 401 && (await call("GET", "/me", null, ann)).id === ann.id);
  await call("POST", "/me/code", {}, ann);
  check("a new code replaces the old one", (await call("POST", "/login/code", { code })).status === 422);

  // Infinite mode.
  const { build } = await import("esbuild");
  const bundle = `${store}/endless.mjs`;
  await build({ entryPoints: [new URL("../../shared/endless.ts", import.meta.url).pathname], bundle: true, format: "esm", outfile: bundle });
  const E = await import(bundle);
  const infinite = (player, game, run) => call("POST", "/endless", { game, ...run }, player);
  const run = { seed: 77, day: dayAt(5) };
  const word7 = (i) => E.endlessPuzzle("five", run, i);
  const wrong6 = words.filter((w) => w !== word7(2)).slice(0, 6);
  let e = await infinite(ann, "five", { ...run, rounds: [[word7(0)], [word7(0), word7(1)], wrong6] });
  check("infinite Five", e.points === 190 && e.rank === 1 && e.players === 1, JSON.stringify(e));
  check("infinite: nothing after the end", (await infinite(ann, "five", { ...run, rounds: [E.endlessPuzzle && wrong6.map((w) => (w === word7(0) ? words[499] : w)), [word7(1)]] })).status === 422);
  check("infinite: unfinished word", (await infinite(ann, "five", { ...run, rounds: [[word7(1)]] })).status === 422);
  await infinite(bob, "five", { ...run, rounds: [[word7(0)]] });
  e = await infinite(ann, "five", { ...run, rounds: [[word7(0)]] });
  check("infinite keeps the best run", e.rank === 1 && (await call("GET", `/board?game=five&range=endless&day=${dayAt(5)}`)).rows.map((r) => [r.name, r.points, r.score, r.rank].join()).join(" ") === "Ann,190,2,1 Bob B.,100,1,2");
  const f0 = E.endlessPuzzle("on-this-day", run, 0), f1 = E.endlessPuzzle("on-this-day", run, 1);
  e = await infinite(ann, "on-this-day", { ...run, rounds: [f0.y, f1.y > 1900 ? 1600 : 2020] });
  check("infinite On This Day ends without years", e.points >= 100, JSON.stringify(e));
  const p0 = E.endlessPuzzle("deep-cut", run, 0);
  e = await infinite(ann, "deep-cut", { ...run, rounds: [p0.a[0][0].split("|")[0], "", "", ""] });
  check("infinite Deep Cut", e.points === 10, JSON.stringify(e));
  check("infinite Deep Cut stops after three misses", (await infinite(ann, "deep-cut", { ...run, rounds: ["", "", "", ""] })).status === 422);
  check("infinite Solitaire, given up", (await infinite(ann, "solitaire", { ...run, rounds: [{ log: ["d"], ms: 900, quit: true }] })).points === 0);
  check("infinite not from the future", (await infinite(ann, "five", { ...run, day: dayAt(9), rounds: [["cigar"]] })).status === 400);
  check("infinite has no board of all games", (await call("GET", `/board?game=all&range=endless&day=${dayAt(5)}`)).status === 400);

  // Infinite per period: the best run counts, runs are not added up.
  const boardInf = async (range, day) => (await call("GET", `/board?mode=infinite&game=five&range=${range}&day=${dayAt(day)}`)).rows.map((r) => `${r.name} ${r.points}`).join();
  await infinite(bob, "five", { ...run, rounds: [[word7(0)], [word7(1)], [word7(2)]], on: dayAt(6) });
  await infinite(ann, "five", { ...run, rounds: [[word7(0)]], on: dayAt(6) });
  check("infinite today", (await boardInf("today", 5)) === "Ann 190,Bob B. 100" && (await boardInf("today", 6)) === "Bob B. 300,Ann 100", await boardInf("today", 6));
  check("infinite this week", (await boardInf("week", 6)) === "Bob B. 300,Ann 190" && (await boardInf("week", 5)) === "Ann 190,Bob B. 100");
  check("infinite all time", (await boardInf("all", 6)) === "Bob B. 300,Ann 190");
  check("infinite: reached before it started", (await infinite(ann, "five", { ...run, rounds: [[word7(0)]], on: dayAt(4) })).status === 400);

  // Groups of friends.
  let g = await call("POST", "/groups", { name: "Family & co" }, ann);
  check("group name refused", g.status === 422);
  g = await call("POST", "/groups", { name: "Family" }, ann);
  const family = g.groups[0];
  check("group made", g.status === 201 && family.owner && family.members === 1 && family.code.length === 8);
  const invite = await call("GET", `/invite?code=${family.code.toLowerCase()}`);
  check("invite shows name and size only", invite.name === "Family" && invite.members === 1 && Object.keys(invite).length === 3, JSON.stringify(invite));
  check("wrong invite", (await call("GET", "/invite?code=ZZZZZZZZ")).status === 404 && (await call("POST", "/groups/join", { code: "nope" }, bob)).status === 422);
  await call("POST", "/groups/join", { code: family.code }, bob);
  g = await call("POST", "/groups/join", { code: family.code }, bob);
  check("joining twice is once", g.groups.length === 1 && g.groups[0].members === 2 && !g.groups[0].owner);
  const boardOf = (range, player, game = "all") => call("GET", `/board?game=${game}&range=${range}&day=${dayAt(5)}&group=${family.id}`, null, player);
  b = await boardOf("today", bob);
  check("group board", b.players === 1 && b.rows[0].name === "Ann" && b.waiting.join() === "Bob B.", JSON.stringify(b));
  check("group board of Infinite", (await boardOf("endless", ann, "five")).players === 2);
  check("group board is for members", (await boardOf("today", cat)).status === 403 && (await boardOf("today", null)).status === 403);
  check("only the owner removes others", (await call("DELETE", `/groups/${family.id}/members/${ann.id}`, null, bob)).status === 403);
  await call("POST", "/groups/join", { code: family.code }, cat);
  check("owner removes a member", (await call("DELETE", `/groups/${family.id}/members/${cat.id}`, null, ann)).groups[0].members === 2);
  await call("DELETE", `/groups/${family.id}/members/${ann.id}`, null, ann);
  check("the next member takes over", (await call("GET", "/groups", null, bob)).groups[0].owner === true && (await call("GET", "/groups", null, ann)).groups.length === 0);
  const twin = await join("Bob phone 2");
  const second = (await call("POST", "/groups", { name: "Class" }, twin)).groups[0];
  await infinite(twin, "five", { ...run, rounds: [[word7(0)], [word7(1)], [word7(2)]] });
  const bobCode = (await call("POST", "/me/code", {}, bob)).code;
  const both = await call("POST", "/login/code", { code: bobCode }, twin);
  g = (await call("GET", "/groups", null, both)).groups;
  check("groups and best runs move along", g.length === 2 && g.every((x) => x.owner) && (await call("GET", "/me/results", null, both)).endless[0].points === 300, JSON.stringify(g));
  r = await call("GET", `/standings?day=${dayAt(5)}`, null, ann);
  check("place over all games", r.overall.rank === 1 && r.overall.players === 1, JSON.stringify(r));

  // Google, with a stand-in for its server.
  const viaGoogle = async (account, player, name, verifier = "my-verifier") => {
    const challenge = createHash("sha256").update("my-verifier").digest("hex");
    const get = (url) => fetch(url, { redirect: "manual", headers: { "x-now": String(clock) } });
    const start = await get(`http://127.0.0.1:8791/v1/login/google?challenge=${challenge}&to=web`);
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    const back = await get(`http://127.0.0.1:8791/v1/login/google/back?${new URLSearchParams({ code: account, state })}`);
    const ticket = back.headers.get("location")?.split("#login=")[1];
    if (!ticket) return { status: back.status, state };
    return { ticket, ...(await call("POST", "/login/google", { ticket, verifier, name }, player)) };
  };
  r = await viaGoogle("g-1");
  check("new Google player needs a name", r.needsName === true, JSON.stringify(r));
  r = await call("POST", "/login/google", { ticket: r.ticket, verifier: "my-verifier", name: "Gina" });
  check("new Google player", r.name === "Gina" && r.logins.join() === "google", JSON.stringify(r));
  const gina = r;
  check("a ticket works once", (await call("POST", "/login/google", { ticket: gina.ticket ?? "x", verifier: "my-verifier" })).status === 422);
  check("same Google account, same player", (await viaGoogle("g-1")).id === gina.id);
  check("ticket without the verifier", (await viaGoogle("g-1", null, undefined, "someone else")).status === 422);
  check("token for another app", (await viaGoogle("other-app")).status === 400);
  check("Google says no", (await viaGoogle("bad")).status === 400);
  // Another app of the studio signs in through here
  const forOther = async (account, to) => {
    const jump = (path) => fetch(`http://127.0.0.1:8791${path}`, { redirect: "manual", headers: { "x-now": String(clock) } }).then((x) => x.headers.get("location"));
    const go = await jump(`/v1/login/google?challenge=${createHash("sha256").update("my-verifier").digest("hex")}&to=${to}`);
    return jump(`/v1/login/google/back?${new URLSearchParams({ code: account, state: new URL(go).searchParams.get("state") })}`);
  };
  const who = (address, more) => call("POST", "/login/google/who", { ticket: address.split("#login=")[1], verifier: "my-verifier", app: "binderful", ...more });
  const [in1, in2, in3] = [await forOther("g-1", "binderful"), await forOther("g-1", "binderful"), await forOther("g-2", "binderful")];
  check("back to the other app", in1.startsWith("https://binderful.misterpicklesstudios.workers.dev/#login="), in1);
  check("only for who started and known apps", (await who(in1, { verifier: "x" })).status === 422 && (await who(in1, { app: "toString" })).status === 422);
  const [w1, w2, w3] = [await who(in1), await who(in2), await who(in3)];
  check("the same person, the same id", /^[0-9a-f]{64}$/.test(w1.subject) && w1.subject === w2.subject && w1.subject !== w3.subject, JSON.stringify([w1, w2, w3]));
  const list = await forOther("g-1", "chaselist"), w4 = await who(list, { app: "chaselist" });
  check("another app, another id", list.startsWith("https://chaselist.misterpicklesstudios.workers.dev/#login=") && /^[0-9a-f]{64}$/.test(w4.subject) && w4.subject !== w1.subject, JSON.stringify(w4));
  check("the other app's ticket works once", (await who(in1)).status === 422);
  const forged = await fetch(`http://127.0.0.1:8791/v1/login/google/back?code=g-1&state=${"a".repeat(64)}.web.${clock + 9e5}.AAAA`, { redirect: "manual", headers: { "x-now": String(clock) } });
  check("forged state", forged.status === 400);
  r = await viaGoogle("g-2", bob);
  check("link Google to an existing player", r.id === bob.id && r.logins.includes("google"), JSON.stringify(r));
  const spare = await join("Spare");
  r = await viaGoogle("g-2", spare);
  check("Google login merges the device's player", r.id === bob.id && (await call("GET", "/me", null, spare)).id === bob.id);
  clock = noon(8);
  await send(bob, "five", { guesses: [words[8]] }, 8);

  check("rename", (await call("PATCH", "/me", { name: "Anna" }, ann)).name === "Anna");
  for (const p of crowd.slice(0, 3)) await call("POST", "/reports", { id: bob.id }, p);
  await call("POST", "/reports", { id: bob.id }, crowd[0]);
  b = await call("GET", `/board?game=five&range=today&day=${dayAt(8)}`, null, bob);
  check("three reports replace a name", b.me.name === `Player ${bob.id}`, JSON.stringify(b.me));
  check("delete everything", (await call("DELETE", "/me", null, bob)).deleted && (await call("GET", `/standings?day=${dayAt(8)}`, null, bob)).status === 401);
  b = await call("GET", `/board?game=five&range=all&day=${dayAt(8)}`);
  check("their groups are gone", (await call("GET", `/invite?code=${second.code}`)).status === 404);
  check("deleted player is gone", b.rows.every((x) => x.id !== bob.id));
} catch (error) {
  console.log(error); console.log(log.slice(-1500)); failed++;
} finally {
  process.kill(-server.pid);
  google.close();
}
console.log(failed ? `${failed} failed` : "All server tests passed");
process.exit(failed ? 1 : 0);

async function solve([seed, ...steps]) {
  // Same rules as shared/solitaire.ts, loaded through a tiny bundle.
  const { build } = await import("esbuild");
  const out = join(store, "solitaire.mjs");
  await build({ entryPoints: [new URL("../../shared/solitaire.ts", import.meta.url).pathname], bundle: true, format: "esm", outfile: out });
  const s = await import(out);
  let game = s.newGame(Number(seed));
  const log = [];
  const go = (m) => { const n = s.step(game, m); if (!n) throw new Error(m); game = n; log.push(m); };
  for (const entry of steps) {
    const [kind, card, to] = entry.split(".").map(Number);
    if (kind < 2) { while (game.table.waste.at(-1) !== card) go("d"); go(kind ? `w:${to}` : "w:f"); }
    else if (kind === 2) go(`${to}:f`);
    else { const from = game.table.columns.findIndex((c) => c.cards.includes(card)); const { cards } = game.table.columns[from]; go(`${from}:${to}:${cards.length - cards.indexOf(card)}`); }
  }
  return log;
}
