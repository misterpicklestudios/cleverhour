// Builds and checks the facts for On This Day. Run: npm run content (inside app/)
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const days = {};
const problems = [];
let day = null;
const lines = readFileSync(new URL('content/sources/on-this-day.txt', root), 'utf8').split('\n');
lines.forEach((line, n) => {
  if (!line.trim() || line.startsWith('#')) return;
  const bad = (why) => problems.push(`line ${n + 1}: ${why}: ${line}`);
  const main = line.match(/^(\d\d)-(\d\d) \| (\d{4}) \| (.+) \| ([^|]+)$/);
  if (main) {
    const [, m, d, year, text, source] = main;
    const date = new Date(Date.UTC(2028, m - 1, d));
    if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== +d) bad('no such date');
    if (days[`${m}-${d}`]) bad('date used twice');
    if (year < 1600 || year > 2025) bad('year outside the slider');
    if (/\b1\d{3}\b|\b20\d\d\b|century|decade/i.test(text)) bad('gives the year away');
    days[`${m}-${d}`] = day = { y: +year, t: text, s: source, more: [] };
    return;
  }
  const fact = line.match(/^[-*] (\d{1,4}(?: BC)?) \| (.+) \| ([^|]+)$/);
  if (!fact || !day) return bad('cannot read this line');
  day.more.push([fact[1], fact[2], fact[3]]);
});
for (const [key, { more }] of Object.entries(days)) if (more.length < 2 || more.length > 5) problems.push(`${key}: ${more.length} short facts`);
if (problems.length) throw new Error(`On This Day:\n  ${problems.join('\n  ')}`);
const keys = Object.keys(days).length;
if (keys !== 366) throw new Error(`${keys} dates instead of 366`);
writeFileSync(new URL('shared/data/on-this-day.json', root), JSON.stringify(days));
console.log(`On This Day: ${keys} dates, ${Object.values(days).reduce((n, d) => n + d.more.length, 0)} short facts`);
