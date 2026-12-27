import { judge, promptsFor, totalPoints } from "../../shared/deep-cut";
import type { Day } from "../../shared/days";
import { fiveScore, isAllowed, isOver, wordFor } from "../../shared/five";
import { dealScore } from "../../shared/endless";
import type { RankedGame } from "../../shared/games";
import { FIRST_YEAR, storyFor, yearScore } from "../../shared/on-this-day";
import { seedFor } from "../../shared/solitaire";

type Proof = Record<string, unknown>;
const isObject = (value: unknown): value is Proof => typeof value === "object" && value !== null && !Array.isArray(value);
const strings = (value: unknown, max: number, length: number): value is string[] =>
  Array.isArray(value) && value.length <= max && value.every((v) => typeof v === "string" && v.length <= length);

/** Plays the result again with the rules of the app. Returns the score, or null if it cannot be real. */
export function scoreOf(game: RankedGame, day: Day, proof: unknown): number | null {
  if (!isObject(proof)) return null;
  switch (game) {
    case "on-this-day": {
      const story = storyFor(day);
      const { guess } = proof;
      if (!story || !Number.isInteger(guess) || (guess as number) < FIRST_YEAR || (guess as number) >= Number(day.slice(0, 4))) return null;
      return yearScore(guess as number, story.y);
    }
    case "deep-cut": {
      const prompts = promptsFor(day);
      if (!strings(proof.answers, prompts.length, 60) || proof.answers.length !== prompts.length) return null;
      return totalPoints(prompts, proof.answers);
    }
    case "five": {
      const answer = wordFor(day);
      if (!strings(proof.guesses, 6, 5) || !proof.guesses.every(isAllowed)) return null;
      const early = proof.guesses.slice(0, -1).includes(answer);
      return isOver(proof.guesses, answer) && !early ? fiveScore(proof.guesses, answer) : null;
    }
    case "solitaire":
      return dealScore(seedFor(day), proof);
  }
}

/** Builds the word index while the Worker starts, so no request has to pay for it. */
export const warmUp = () => void judge(promptsFor("2027-01-01")[0], "zzzzzzzz");
