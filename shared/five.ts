import solutions from "./data/five-solutions.json";
import packed from "./data/five-guesses.json";
import { dayIndex, type Day } from "./days";

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

export type Mark = "hit" | "near" | "miss";

const allowed = new Set<string>();
for (let i = 0; i < packed.length; i += WORD_LENGTH) allowed.add(packed.slice(i, i + WORD_LENGTH));

export const wordFor = (day: Day): string => solutions[dayIndex(day, solutions.length)];
export const isAllowed = (guess: string): boolean => allowed.has(guess);

/** Marks a guess. Each letter of the answer is used once, hits first, so double letters are right. */
export function markGuess(guess: string, answer: string): Mark[] {
  const marks: Mark[] = Array(guess.length).fill("miss");
  const left: Record<string, number> = {};
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) marks[i] = "hit";
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < guess.length; i++) {
    if (marks[i] !== "hit" && left[guess[i]] > 0) {
      marks[i] = "near";
      left[guess[i]]--;
    }
  }
  return marks;
}

/** Best mark known per letter, for the keyboard. */
export function letterMarks(guesses: string[], answer: string): Record<string, Mark> {
  const rank = { miss: 0, near: 1, hit: 2 };
  const best: Record<string, Mark> = {};
  for (const guess of guesses)
    markGuess(guess, answer).forEach((mark, i) => {
      const letter = guess[i];
      if (!(letter in best) || rank[mark] > rank[best[letter]]) best[letter] = mark;
    });
  return best;
}

export const isSolved = (guesses: string[], answer: string) => guesses[guesses.length - 1] === answer;
export const isOver = (guesses: string[], answer: string) =>
  isSolved(guesses, answer) || guesses.length >= MAX_GUESSES;

/** Higher is better: 6 for one guess down to 1 for six guesses, 0 when not solved. */
export const fiveScore = (guesses: string[], answer: string): number =>
  isSolved(guesses, answer) ? MAX_GUESSES + 1 - guesses.length : 0;
