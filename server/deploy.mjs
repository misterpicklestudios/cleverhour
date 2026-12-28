// Puts the ranking online. Needs CLOUDFLARE_API_TOKEN; does nothing without it.
// CLOUDFLARE_ACCOUNT_ID is only needed when the token can reach more than one account.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";

if (!process.env.CLOUDFLARE_API_TOKEN && process.env.API_URL) {
  // The server is online already and is not updated from here.
  const url = process.env.API_URL.trim().replace(/\/+$/, "");
  const up = await fetch(`${url}/v1/health`).then((r) => r.ok, () => false);
  if (!up) {
    console.log("::error::The ranking at API_URL does not answer.");
    process.exit(1);
  }
  console.log("::notice::Using the ranking that is online already.");
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `api=${url}\n`);
  process.exit(0);
}
if (!process.env.CLOUDFLARE_API_TOKEN) {
  console.log("::notice::The ranking is not online yet. Add the secret CLOUDFLARE_API_TOKEN to deploy it.");
  process.exit(0);
}
if (!process.env.CLOUDFLARE_ACCOUNT_ID) {
  const answer = await fetch("https://api.cloudflare.com/client/v4/accounts", { headers: { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN.trim()}` } }).then((r) => r.json());
  if (answer.result?.length !== 1) {
    const why = answer.success ? `The token can reach ${answer.result.length} accounts. It needs Account Settings Read, or add the secret CLOUDFLARE_ACCOUNT_ID.` : `Cloudflare refused the token: ${answer.errors?.map((e) => e.message).join(", ")}`;
    console.log(`::error::${why}`);
    process.exit(1);
  }
  process.env.CLOUDFLARE_ACCOUNT_ID = answer.result[0].id;
}
const wrangler = (...args) => {
  try {
    return execFileSync("npx", ["wrangler", ...args], { encoding: "utf8", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const text = `${error.stdout}\n${error.stderr}`.replace(/\u001b\[[\d;]*m/g, "").trim();
    console.log(`::error title=wrangler ${args.slice(0, 3).join(" ")}::${text.slice(-1200).replace(/\n/g, "%0A")}`);
    process.exit(1);
  }
};
const config = JSON.parse(readFileSync("wrangler.json", "utf8"));
const db = config.d1_databases[0];
const find = () => JSON.parse(wrangler("d1", "list", "--json")).find((d) => d.name === db.database_name)?.uuid;
let id = find();
if (!id) {
  wrangler("d1", "create", db.database_name, "--location", "weur");
  id = find();
}
db.database_id = id;
writeFileSync("wrangler.deploy.json", JSON.stringify(config));
// Signing in with Google stays off until both values exist.
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
if (GOOGLE_CLIENT_ID && !GOOGLE_CLIENT_SECRET) console.log("::warning::GOOGLE_CLIENT_SECRET is missing, so signing in with Google stays off.");
wrangler("d1", "migrations", "apply", "DB", "--remote", "-c", "wrangler.deploy.json");
const url = wrangler("deploy", "-c", "wrangler.deploy.json").match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
  const file = `${process.env.RUNNER_TEMP ?? "/tmp"}/google.json`;
  writeFileSync(file, JSON.stringify({ GOOGLE_CLIENT_ID: GOOGLE_CLIENT_ID.trim(), GOOGLE_CLIENT_SECRET: GOOGLE_CLIENT_SECRET.trim() }));
  wrangler("secret", "bulk", file, "-c", "wrangler.deploy.json");
  rmSync(file);
  console.log("::notice::Signing in with Google is on.");
}
// The app of the first testers has another id. Whoever deploys for them passes these along; they are never in this repository.
const legacy = Object.fromEntries(["LEGACY_APP_ID", "LEGACY_UPDATE"].filter((k) => process.env[k]).map((k) => [k, process.env[k].trim()]));
if (Object.keys(legacy).length) {
  const file = `${process.env.RUNNER_TEMP ?? "/tmp"}/legacy.json`;
  writeFileSync(file, JSON.stringify(legacy));
  wrangler("secret", "bulk", file, "-c", "wrangler.deploy.json");
  rmSync(file);
}
if (!url) throw new Error("Deployed, but no workers.dev address found");
// A brand-new address can take a minute before it answers.
let up = false;
for (let i = 0; i < 24 && !up; i++) {
  up = await fetch(`${url}/v1/health`).then((r) => r.ok, () => false);
  if (!up) await new Promise((r) => setTimeout(r, 5000));
}
if (!up) throw new Error(`${url} does not answer`);
console.log(`::notice::The ranking is online at ${url}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `api=${url}\n`);
