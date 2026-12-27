import { FIRST_DAY } from "../../../../shared/days";
import { fiveScore, isOver, isSolved, MAX_GUESSES, wordFor } from "../../../../shared/five";
import { t } from "../../i18n/en";
import type { GameModule } from "../types";
import { FiveScreen } from "./FiveScreen";

export interface FiveState {
  guesses: string[];
}

export const five: GameModule<string, FiveState> = {
  id: "five",
  activeFrom: FIRST_DAY,
  has: () => true,
  load: wordFor,
  status: (answer, { guesses }) => (isOver(guesses, answer) ? "done" : "playing"),
  score: (answer, { guesses }) => fiveScore(guesses, answer),
  proof: ({ guesses }) => ({ guesses }),
  scoreLabel: (score) => (score ? t.five.solvedShort(MAX_GUESSES + 1 - score) : t.five.missedShort),
  shareLine: (score) => `${score ? MAX_GUESSES + 1 - score : "X"}/${MAX_GUESSES}`,
  progress: (_, { guesses }) => guesses.length / MAX_GUESSES,
  summary: (answer, { guesses }) =>
    isSolved(guesses, answer)
      ? t.five.solvedShort(guesses.length)
      : isOver(guesses, answer)
        ? t.five.missedShort
        : t.five.dial(guesses.length, MAX_GUESSES),
  Screen: FiveScreen,
};
