// Builds the Deep Cut questions and the day schedule. Run: npm run content (inside app/)
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const PER_DAY = 7;
const DAYS = 420;


export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and')
  .replace(/['’.!?:,()]/g, '').replace(/^(the|an|a) (?=.)/, '').replace(/[\s\-/]+/g, '');

const parse = (line) => line.split(/,\s+/).map((x) => x.trim().replace(/,$/, '')).filter(Boolean).map((x) => x.split('='));

// Word frequency, only used to rank everyday words. Extracted from FrequencyWords by Hermit Dave (CC BY-SA 4.0).
const freq = JSON.parse(read('content/sources/word-frequency.json'));
const rank = (answer) => Math.max(...answer[0].toLowerCase().split(/[\s-]+/).map((w) => freq[w] ?? 60000)) * (/[\s-]/.test(answer[0]) ? 8 : 1);
const byWord = (list) => [...list].sort((a, b) => rank(a) - rank(b));
const title = (list) => list.map(([a, ...rest]) => [a[0].toUpperCase() + a.slice(1), ...rest]);

// --- Base lists
const base = {};
for (const block of read('content/sources/deep-cut-base.txt').split(/^\[/m).slice(1)) {
  const [head, ...lines] = block.trim().split('\n');
  const [name, flag] = head.split(']');
  const list = parse(lines.join(' '));
  base[name] = flag === '~' ? title(byWord(list)) : list;
}

const prompts = [];
const add = (q, family, answers) => prompts.push({ q, family, answers });

// --- Hand-written questions
let current = null;
for (const line of read('content/sources/deep-cut.txt').split('\n')) {
  if (line.startsWith('? ')) {
    const [, q, family, flag] = line.match(/^\? (.+) \| (\w+)(~?)$/);
    current = { q, family, flag };
  } else if (current && line.trim()) {
    const list = parse(line);
    add(current.q, current.family, current.flag ? title(byWord(list)) : list);
    current = null;
  }
}
const hand = (start) => {
  const found = prompts.find((p) => p.q === start);
  if (!found) throw new Error(`No question "${start}"`);
  return found.answers;
};

// --- Questions made from the lists
const byLetter = (list, letters, min, question, family) => {
  for (const letter of letters) {
    // Only spellings with the right letter count: "maize" is no answer for C, even if corn is.
    const hits = list.map((forms) => forms.filter((a) => norm(a).startsWith(letter.toLowerCase()))).filter((forms, i) => forms.length && (family !== 'countries' || forms[0] === list[i][0]));
    if (hits.length >= min) add(question.replace('#', letter), family, hits);
  }
};
const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const merge = (...lists) => {
  const seen = new Map();
  for (const list of lists) for (const a of list) if (!seen.has(norm(a[0]))) seen.set(norm(a[0]), a);
  return [...seen.values()];
};

const world = createRequire(new URL('app/package.json', root))('world-countries');
const info = new Map();
for (const country of base.countries) {
  const keys = new Set(country.map(norm));
  const hit = world.find((w) => keys.has(norm(w.name.common))) ?? world.find((w) => keys.has(norm(w.name.official)) || w.altSpellings.some((s) => s.length > 3 && keys.has(norm(s))));
  if (!hit) throw new Error(`No data for ${country[0]}`);
  info.set(country[0], hit);
}
if (new Set([...info.values()].map((i) => i.cca3)).size !== base.countries.length) throw new Error('Two countries share data');
const countries = (test) => base.countries.filter((c) => test(info.get(c[0]), c[0]));
const both = { Asia: ['TUR', 'RUS', 'EGY', 'GEO', 'ARM', 'AZE', 'CYP', 'KAZ', 'TLS'], Europe: ['TUR', 'RUS', 'GEO', 'ARM', 'AZE', 'CYP', 'KAZ'], Africa: ['EGY'], Oceania: ['IDN', 'TLS'] };
const inside = (region) => (i) => i.region === region || both[region]?.includes(i.cca3);
add('A country in Africa', 'countries', countries(inside('Africa')));
add('A country in Asia', 'countries', countries(inside('Asia')));
add('A country in Europe', 'countries', countries(inside('Europe')));
add('A country in Oceania', 'countries', countries((i) => inside('Oceania')(i)));
add('A country in South America', 'countries', countries((i) => i.subregion === 'South America'));
add('A country in North America, Central America or the Caribbean', 'countries', countries((i) => i.region === 'Americas' && i.subregion !== 'South America'));
add('A landlocked country', 'countries', countries((i) => i.landlocked));
for (const [code, label] of [['spa', 'Spanish'], ['fra', 'French'], ['ara', 'Arabic'], ['por', 'Portuguese'], ['deu', 'German']])
  add(`A country where ${label} is an official language`, 'countries', countries((i, n) => code in i.languages || (code === 'deu' && n === 'Italy') || (code === 'fra' && ['Rwanda', 'Vanuatu'].includes(n)) || (code === 'ara' && ['Israel'].includes(n))));
for (const n of [4, 5, 6]) add(`A country with exactly ${['four', 'five', 'six'][n - 4]} letters`, 'countries', base.countries.map((forms) => forms.filter((c) => c.length === n && /^[a-z]+$/i.test(c) && !['Korea'].includes(c))).filter((forms, i) => forms[0] === base.countries[i][0]));
add('A country whose name ends in "land"', 'countries', base.countries.filter(([c]) => /land$/.test(c)));
byLetter(base.countries, AZ, 5, 'A country starting with #', 'countries');
const independent = new Set([...info.values()].map((i) => i.cca3));
for (const [name] of base.countries.slice(0, 80)) {
  const borders = info.get(name).borders.filter((b) => independent.has(b));
  if (borders.length >= 5) add(`A country that borders ${name === 'Netherlands' ? 'the Netherlands' : name}`, 'borders', countries((i) => borders.includes(i.cca3)));
}
const alsoCapital = { Kyiv: ['Kiev'], 'Washington D.C.': ['Washington', 'Washington DC'], 'Sri Jayawardenepura Kotte': ['Colombo', 'Kotte'], Bern: ['Berne'], 'Mexico City': [], 'Nur-Sultan': ['Astana'], Astana: ['Nur-Sultan'], Beijing: ['Peking'], 'City of San Marino': ['San Marino'], 'Vatican City': ['Vatican'], "Sana'a": ['Sana'], "N'Djamena": ['Ndjamena'], 'Yangon': ['Naypyidaw'], Naypyidaw: ['Nay Pyi Taw'], Ulaanbaatar: ['Ulan Bator'], 'Port of Spain': [], "St. George's": ['Saint Georges'], 'St. John\'s': ['Saint Johns'], Brussels: [], Copenhagen: [], Lisbon: [], Jerusalem: [] };
const capitals = (test) => countries(test).filter(([c]) => !['Israel', 'Palestine'].includes(c)).flatMap(([c]) => (c === 'South Africa' ? ['Pretoria', 'Cape Town', 'Bloemfontein'] : c === 'Bolivia' ? ['La Paz', 'Sucre'] : info.get(c).capital).filter(Boolean).map((x) => [x, ...(alsoCapital[x] ?? [])]));
for (const region of ['Africa', 'Asia', 'Europe']) add(`The capital of a country in ${region}`, 'capitals', capitals((i) => inside(region)(i)));
add('The capital of a country in the Americas', 'capitals', capitals((i) => i.region === 'Americas'));
byLetter(merge(capitals(() => true)), AZ, 7, 'A national capital starting with #', 'capitals');

add('A US state', 'usa', base.states);
byLetter(base.states, AZ, 4, 'A US state starting with #', 'usa');
add('A chemical element', 'elements', base.elements);
byLetter(base.elements, AZ, 5, 'A chemical element starting with #', 'elements');
add('An element whose symbol is a single letter', 'elements', base.elements.filter(([e]) => ['Hydrogen', 'Boron', 'Carbon', 'Nitrogen', 'Oxygen', 'Fluorine', 'Phosphorus', 'Sulfur', 'Potassium', 'Vanadium', 'Yttrium', 'Iodine', 'Tungsten', 'Uranium'].includes(e)));
const animals = merge(base.animals, hand('A whale or dolphin').slice(0, 8), hand('A big or small wild cat').slice(0, 14));
byLetter(animals, AZ, 10, 'An animal starting with #', 'animals');
byLetter(title(byWord(merge(hand('A fruit'), hand('A vegetable')))), AZ, 9, 'A fruit or vegetable starting with #', 'food');
byLetter(byWord(merge(hand('A string instrument'), hand('A wind or brass instrument'), hand('A percussion instrument'))), AZ, 8, 'A musical instrument starting with #', 'music');
byLetter(hand('A car brand'), AZ, 7, 'A car brand starting with #', 'travel');
byLetter(hand('A dog breed'), AZ, 8, 'A dog breed starting with #', 'dogs');
byLetter(hand('A cheese'), AZ, 8, 'A cheese starting with #', 'food');
byLetter(merge(hand('A Greek god or goddess'), hand('A Roman god or goddess')), AZ, 9, 'A Greek or Roman god starting with #', 'myth');
byLetter(hand('A branch of science'), AZ, 7, 'A branch of science starting with #', 'science');

// --- Tiers and checks
const POINTS = [0.1, 0.25, 0.45, 0.65, 0.85, 1];
const warnings = [];
const out = prompts.map(({ q, family, answers }) => {
  const seen = new Set();
  const kept = [];
  for (const forms of answers) {
    if (seen.has(norm(forms[0]))) { warnings.push(`${q}: "${forms[0]}" twice`); continue; }
    kept.push(forms.filter((f, i) => { const k = norm(f); if (!k || seen.has(k)) return false; seen.add(k); return true; }));
  }
  if (kept.length < 4) throw new Error(`${q}: only ${kept.length} answers`);
  return { q, f: family, a: kept.map((forms, i) => [forms.join('|'), POINTS.findIndex((p) => (i + 0.5) / kept.length <= p) + 1]) };
});
if (new Set(out.map((p) => p.q)).size !== out.length) throw new Error('Duplicate question');

// --- Fixed order. Existing questions keep their place and days that are already planned never change.
const poolFile = new URL('shared/data/deep-cut.json', root);
const old = existsSync(poolFile) ? JSON.parse(readFileSync(poolFile, 'utf8')) : { prompts: [], days: [] };
const index = new Map(old.prompts.map((p, i) => [p.q, i]));
const pool = old.prompts.map((p) => out.find((n) => n.q === p.q) ?? p);
for (const p of out) if (!index.has(p.q)) { index.set(p.q, pool.length); pool.push(p); }

let seed = 4711 + old.days.length;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const days = [...old.days];
const last = pool.map(() => -9999);
days.forEach((day, d) => day.forEach((i) => (last[i] = d)));
const size = {};
for (const p of pool) size[p.f] = (size[p.f] ?? 0) + 1;
const geo = new Set(['countries', 'borders', 'capitals', 'usa', 'geography']);
while (days.length < DAYS) {
  const d = days.length;
  const order = pool.map((p, i) => ({ i, p, wait: Math.min(d - last[i], 500) + rand() * 6 })).sort((a, b) => b.wait - a.wait);
  const pick = [];
  for (const strict of [true, false]) for (const { i, p } of order) {
    if (pick.length === PER_DAY) break;
    if (pick.includes(i)) continue;
    const same = pick.filter((x) => pool[x].f === p.f).length;
    if (strict ? same || (geo.has(p.f) && pick.filter((x) => geo.has(pool[x].f)).length >= 3) : same > 1) continue;
    pick.push(i);
  }
  for (let i = pick.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pick[i], pick[j]] = [pick[j], pick[i]]; }
  pick.forEach((i) => (last[i] = d));
  days.push(pick);
}
const seenAt = new Map();
let gap = Infinity;
days.forEach((day, d) => day.forEach((i) => { if (seenAt.has(i)) gap = Math.min(gap, d - seenAt.get(i)); seenAt.set(i, d); }));
writeFileSync(poolFile, JSON.stringify({ prompts: pool, days }));
console.log(`Deep Cut: ${pool.length} questions, ${pool.reduce((n, p) => n + p.a.length, 0)} answers, ${days.length} days, a question returns after at least ${gap} days`);
console.log('Per family:', size);
if (warnings.length) console.log(`Dropped ${warnings.length} repeats:\n  ${warnings.join('\n  ')}`);
