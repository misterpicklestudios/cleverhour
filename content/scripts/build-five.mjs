// Builds the word data for Five. Run: npm run content (inside app/)
// - guesses: every 5-letter word in SCOWL up to size 70, all spellings
// - solutions: hand-picked words, American spelling, in a fixed order
// The order file is append-only, so a date keeps its word after every update.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const require = createRequire(new URL('app/package.json', root));
const sizes = [10, 20, 35, 40, 50, 55, 60, 70];
const load = (dialect, max) =>
  sizes.filter((s) => s <= max).flatMap((s) => require(`wordlist-english/${dialect}-words-${s}.json`));

const everything = new Set(['english', 'american', 'british', 'canadian', 'australian'].flatMap((d) => load(d, 70)));
const american = new Set([...load('english', 40), ...load('american', 40)]);
const guesses = [...everything].filter((w) => /^[a-z]{5}$/.test(w)).sort();

const fail = [];
const picks = [...new Set(readFileSync(new URL('content/sources/five-picks.txt', root), 'utf8').split(/\s+/).filter(Boolean))];
const good = picks.filter((w) => {
  const why =
    !/^[a-z]{5}$/.test(w) ? 'not 5 letters'
    : !american.has(w) ? 'not a common American spelling'
    : w.endsWith('s') && !w.endsWith('ss') && american.has(w.slice(0, -1)) ? 'simple plural'
    : null;
  if (why) fail.push(`${w}: ${why}`);
  return !why;
});
if (fail.length) console.warn(`Skipped picks:\n  ${fail.join('\n  ')}`);

const orderFile = new URL('shared/data/five-solutions.json', root);
const order = existsSync(orderFile) ? JSON.parse(readFileSync(orderFile, 'utf8')) : [];
const have = new Set(order);
let seed = 20261227 + order.length;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const fresh = good.filter((w) => !have.has(w));
for (let i = fresh.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
}
const solutions = [...order, ...fresh];
if (new Set(solutions).size !== solutions.length) throw new Error('Duplicate solution');
if (solutions.length < 90) throw new Error('Fewer than 90 days of words');
for (const w of solutions) if (!everything.has(w)) throw new Error(`${w} is not an allowed guess`);

writeFileSync(orderFile, JSON.stringify(solutions));
writeFileSync(new URL('shared/data/five-guesses.json', root), JSON.stringify(guesses.join('')));
console.log(`Five: ${solutions.length} solutions, ${guesses.length} allowed guesses`);
