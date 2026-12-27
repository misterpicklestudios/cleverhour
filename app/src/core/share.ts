import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import type { Day } from "../../../shared/days";
import { pointsFor } from "../../../shared/ranking";
import { APP_NAME, GAME_NAMES, SITE_URL, type GameId } from "../config/app";
import { activeGames, dial } from "../games/registry";
import { t } from "../i18n/en";
import { getPlay, store } from "./store";
import { ordinal } from "./words";

const MARKS: Record<GameId, string> = { "on-this-day": "📅", "deep-cut": "🚀", five: "🔤", solitaire: "♠️" };

/** Your day in a few lines, without giving any answer away. */
export function dayText(day: Day): string {
  const date = new Intl.DateTimeFormat(t.locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  const games = activeGames(day);
  const lines: string[] = [];
  let total = 0;
  for (const id of dial) {
    const game = games.find((g) => g.id === id);
    const play = getPlay(day, id);
    if (!game || play?.status !== "done") continue;
    total += pointsFor(id, play.score ?? 0);
    lines.push(`${MARKS[id]} ${GAME_NAMES[id]}: ${game.shareLine(play.score ?? 0)}`);
  }
  const place = store.overall?.day === day && store.overall.players > 1 ? ` (${t.ranking.place(ordinal(store.overall.rank), store.overall.players)})` : "";
  return [`${APP_NAME}, ${date}`, ...lines, `⭐ ${t.points(total)}${place}`, SITE_URL].join("\n");
}

export const runText = (id: GameId, points: number, detail: string) => `${MARKS[id]} ${t.share.run(APP_NAME, GAME_NAMES[id], points, detail)}\n${SITE_URL}`;

/** Opens the share sheet of the phone. Without one, the text goes to the clipboard. */
export async function share(text: string): Promise<"shared" | "copied" | "failed"> {
  try {
    if (Capacitor.isNativePlatform()) await Share.share({ text, dialogTitle: t.share.title });
    else if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      return "copied";
    }
    return "shared";
  } catch (error) {
    // Closing the share sheet is not a problem.
    if (/cancel|abort/i.test(`${(error as Error).name} ${(error as Error).message}`)) return "shared";
    try {
      await navigator.clipboard.writeText(text);
      return "copied";
    } catch {
      return "failed";
    }
  }
}
