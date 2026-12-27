import { FIRST_DAY } from "../../../../shared/days";
import { promptsFor, totalPoints, type Prompt } from "../../../../shared/deep-cut";
import { t } from "../../i18n/en";
import type { GameModule } from "../types";
import { DeepCutScreen } from "./DeepCutScreen";

export interface DeepCutState {
  /** What the player typed; empty means out of time. */
  answers: string[];
  /** When the open question runs out, or null between two questions. */
  deadline: number | null;
}

export const deepCut: GameModule<Prompt[], DeepCutState> = {
  id: "deep-cut",
  activeFrom: FIRST_DAY,
  has: () => true,
  load: promptsFor,
  status: (prompts, { answers }) => (answers.length >= prompts.length ? "done" : "playing"),
  score: (prompts, { answers }) => totalPoints(prompts, answers),
  proof: ({ answers }) => ({ answers }),
  scoreLabel: t.points,
  shareLine: (score) => `${score}/700`,
  progress: (prompts, { answers }) => answers.length / prompts.length,
  summary: (prompts, { answers }) =>
    answers.length >= prompts.length ? t.points(totalPoints(prompts, answers)) : t.deepCut.dial(answers.length, prompts.length),
  Screen: DeepCutScreen,
};
