import data from "./data/deep-cut.json";
import packed from "./data/five-guesses.json";
import { dayIndex, type Day } from "./days";

export const SECONDS = 25;
export const POINTS = [10, 25, 40, 60, 80, 100];

export interface Prompt {
  q: string;
  /** Accepted spellings joined by "|", then the tier from 1 (obvious) to 6 (rare). */
  a: [string, number][];
}
export interface Verdict {
  name: string;
  tier: number;
  points: number;
}

const { prompts, days } = data as unknown as { prompts: Prompt[]; days: number[][] };
export const promptsFor = (day: Day): Prompt[] => days[dayIndex(day, days.length)].map((i) => prompts[i]);

/** Capitals, accents, punctuation, articles, spaces and American or British spelling do not matter. */
export const normalize = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’ʻ`.!?:,()"]/g, "")
    .trim()
    .replace(/^(the|an|a)\s+(?=\S)/, "")
    .replace(/\bst\b/g, "saint")
    .replace(/grey/g, "gray")
    .replace(/colour/g, "color")
    .replace(/centre/g, "center")
    .replace(/theatre/g, "theater")
    .replace(/metre/g, "meter")
    .replace(/[\s\-/]+/g, "");

/** Edits needed to turn a into b; two swapped letters count as one. Stops early above `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + change);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    if (Math.min(...next) > max) return max + 1;
    before = row;
    row = next;
  }
  return row[b.length];
}

let known: Set<string> | null = null;
/** Is this a real word or an answer somewhere? Then it is what the player meant, not a typo. */
function isKnown(word: string): boolean {
  if (!known) {
    known = new Set(prompts.flatMap((p) => p.a.flatMap(([forms]) => forms.split("|").map(normalize))));
    for (let i = 0; i < packed.length; i += 5) known.add(packed.slice(i, i + 5));
  }
  return known.has(word);
}

const digits = (s: string) => s.replace(/\D/g, "");

export function judge(prompt: Prompt, input: string): Verdict | null {
  const typed = normalize(input);
  if (!typed) return null;
  const verdict = ([forms, tier]: [string, number]): Verdict => ({ name: forms.split("|")[0], tier, points: POINTS[tier - 1] });
  const forms = prompt.a.map((answer) => ({ answer, keys: answer[0].split("|").map(normalize) }));

  const exact = forms.find(({ keys }) => keys.includes(typed));
  if (exact) return verdict(exact.answer);
  const singular = [typed.replace(/s$/, ""), typed.replace(/es$/, ""), typed.replace(/ies$/, "y")].filter((s) => s !== typed && s.length > 1);
  const plural = forms.find(({ keys }) => keys.some((key) => singular.includes(key) || key === `${typed}s`));
  if (plural) return verdict(plural.answer);
  if (isKnown(typed)) return null;

  let best = 3;
  let hits: [string, number][] = [];
  for (const { answer, keys } of forms)
    for (const key of keys) {
      const max = key.length >= 9 ? 2 : key.length >= 5 ? 1 : 0;
      if (!max || digits(key) !== digits(typed)) continue;
      const d = distance(typed, key, max);
      if (d > max || d > best) continue;
      if (d < best) hits = [];
      best = d;
      if (!hits.includes(answer)) hits.push(answer);
    }
  // Two answers equally close: we cannot tell which one was meant.
  return hits.length === 1 ? verdict(hits[0]) : null;
}

export const totalPoints = (list: Prompt[], answers: string[]): number =>
  answers.reduce((sum, answer, i) => sum + (judge(list[i], answer)?.points ?? 0), 0);

/** A few rare answers that score more than this tier. */
export const rarer = (prompt: Prompt, given = 0, count = 3): string[] =>
  prompt.a
    .filter(([, tier]) => tier >= 5 && tier > given)
    .slice(0, count)
    .map(([forms]) => forms.split("|")[0]);
