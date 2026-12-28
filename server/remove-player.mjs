// One time only: removes one player with everything that belongs to it, at the owner's request.
// Refuses when the number and the name do not belong together, or when the player signs in with Google.
import { execFileSync } from "node:child_process";
const [id, name, where = "--remote", ...more] = process.argv.slice(2);
if (!/^\d+$/.test(id) || !/^\w+$/.test(name)) throw new Error("which player?");
const fail = (why) => { console.log(`::error::${why}`); process.exit(1); };
if (where === "--remote" && !process.env.CLOUDFLARE_ACCOUNT_ID) {
  const a = await fetch("https://api.cloudflare.com/client/v4/accounts", { headers: { authorization: `Bearer ${(process.env.CLOUDFLARE_API_TOKEN ?? "").trim()}` } }).then((r) => r.json());
  if (a.result?.length !== 1) fail("No access to the account");
  process.env.CLOUDFLARE_ACCOUNT_ID = a.result[0].id;
}
const wrangler = (...args) => execFileSync("npx", ["wrangler", ...args], { encoding: "utf8", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "inherit"] });
const run = (sql) => JSON.parse(wrangler("d1", "execute", where === "--remote" ? "clever-hour" : "DB", where, ...more, "--json", "--command", sql));
const rows = (sql) => run(sql)[0].results;
const count = () => rows(`SELECT (SELECT COUNT(*) FROM players) AS players, (SELECT COUNT(*) FROM players WHERE id = ${id}) AS player, (SELECT COUNT(*) FROM results WHERE player_id = ${id}) AS results, (SELECT COUNT(*) FROM results WHERE player_id <> ${id}) AS others, (SELECT COUNT(*) FROM runs WHERE player_id = ${id}) AS runs, (SELECT COUNT(*) FROM sessions WHERE player_id = ${id}) AS sessions, (SELECT COUNT(*) FROM logins WHERE player_id = ${id}) AS logins, (SELECT COUNT(*) FROM members WHERE player_id = ${id}) AS memberships`)[0];
if (rows(`SELECT COUNT(*) AS n FROM players WHERE id = ${id} AND name = '${name}'`)[0].n !== 1) fail("The number and the name do not belong together. Nothing is removed.");
if (rows(`SELECT COUNT(*) AS n FROM logins WHERE player_id = ${id} AND provider = 'google'`)[0].n) fail("This player signs in with Google. Nothing is removed.");
const before = count(); console.log("::notice::before " + JSON.stringify(before));
// The same steps as "Delete my online data" in the app
run([
  `DELETE FROM members WHERE player_id = ${id}`,
  `UPDATE friend_groups SET owner_id = (SELECT player_id FROM members m WHERE m.group_id = friend_groups.id ORDER BY joined_at, player_id LIMIT 1) WHERE owner_id = ${id} AND EXISTS (SELECT 1 FROM members m WHERE m.group_id = friend_groups.id)`,
  `DELETE FROM friend_groups WHERE owner_id = ${id} AND NOT EXISTS (SELECT 1 FROM members m WHERE m.group_id = friend_groups.id)`,
  ...["runs", "results", "sessions", "logins"].map((t) => `DELETE FROM ${t} WHERE player_id = ${id}`),
  `DELETE FROM reports WHERE player_id = ${id} OR reporter_id = ${id}`,
  `DELETE FROM players WHERE id = ${id}`,
].join("; "));
const after = count(); console.log("::notice::after " + JSON.stringify(after));
if (after.player || after.results || after.runs || after.sessions || after.logins || after.memberships || after.players !== before.players - 1 || after.others < before.others) fail("Not as expected");
