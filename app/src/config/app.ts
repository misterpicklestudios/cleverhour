/** The only place where the app name and the game names live. */
export const APP_NAME = "Clever Hour";
export const APP_ID = "io.github.misterpicklestudios.cleverhour";

export const SITE_URL = "https://misterpicklestudios.github.io/cleverhour/";

export const GAME_NAMES = {
  "on-this-day": "On This Day",
  "deep-cut": "Deep Cut",
  five: "Five",
  solitaire: "Solitaire",
} as const;

export type GameId = keyof typeof GAME_NAMES;
