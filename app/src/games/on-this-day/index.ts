import { FIRST_DAY } from "../../../../shared/days";
import { storyFor, yearScore, type Story } from "../../../../shared/on-this-day";
import { t } from "../../i18n/en";
import type { GameModule } from "../types";
import { OnThisDayScreen } from "./OnThisDayScreen";

export interface OnThisDayState {
  guess: number;
}

export const onThisDay: GameModule<Story, OnThisDayState> = {
  id: "on-this-day",
  activeFrom: FIRST_DAY,
  has: (date) => storyFor(date) !== null,
  load: (date) => storyFor(date)!,
  status: () => "done",
  score: (story, { guess }) => yearScore(guess, story.y),
  proof: ({ guess }) => ({ guess }),
  scoreLabel: t.points,
  shareLine: t.points,
  progress: () => 1,
  summary: (story, { guess }) => t.points(yearScore(guess, story.y)),
  Screen: OnThisDayScreen,
};
