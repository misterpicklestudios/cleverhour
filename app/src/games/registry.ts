import type { Day } from "../../../shared/days";
import type { GameId } from "../config/app";
import { deepCut } from "./deep-cut";
import { five } from "./five";
import { onThisDay } from "./on-this-day";
import { solitaire } from "./solitaire";
import type { GameModule } from "./types";

/** To add a game: build its module and add it here. */
const games = [onThisDay, deepCut, five, solitaire] as unknown as GameModule[];

/** Order on the dial. */
export const dial: GameId[] = ["on-this-day", "deep-cut", "five", "solitaire"];

export const activeGames = (day: Day) => games.filter((game) => game.activeFrom <= day && game.has(day));

export const gameById = (id: GameId): GameModule => {
  const game = games.find((g) => g.id === id);
  if (!game) throw new Error(`Unknown game: ${id}`);
  return game;
};
