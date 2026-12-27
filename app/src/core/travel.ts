import { flushSync } from "preact/compat";
import { calm } from "./motion";
import { setTraveler, store, type Route } from "./store";

const TABS = ["home", "infinite", "ranking", "settings"];
const isGame = (route: Route) => route.name === "game" || route.name === "run";

function wayFrom(from: Route, to: Route, back: boolean): string {
  if (isGame(to)) return isGame(from) ? "next" : "open";
  if (isGame(from)) return "close";
  const [a, b] = [TABS.indexOf(from.name), TABS.indexOf(to.name)];
  if (a >= 0 && b >= 0) return b > a ? "tab-right" : "tab-left";
  return back ? "pop" : "push";
}

/** A game grows out of its own quarter of the dial and shrinks back into it. */
function aim(route: Route) {
  const id = "gameId" in route ? route.gameId : "";
  const door = document.querySelector(`.quarter.game-${id}, .run-card.game-${id}`)?.getBoundingClientRect();
  const { style } = document.documentElement;
  style.setProperty("--door-x", `${door ? door.x + door.width / 2 : innerWidth / 2}px`);
  style.setProperty("--door-y", `${door ? door.y + door.height / 2 : innerHeight * 0.6}px`);
}

let current: ViewTransition | null = null;

/** Moves between screens. Phones without view transitions simply switch. */
export function setUpTravel() {
  setTraveler((to, back, update) => {
    const from = store.route;
    if (!document.startViewTransition || document.hidden || calm()) return update();
    const way = wayFrom(from, to, back);
    const root = document.documentElement;
    root.dataset.way = way;
    if (way === "open") aim(to);
    const trip = document.startViewTransition(() => {
      flushSync(update);
      if (way === "close") aim(from);
    });
    current = trip;
    // A newer trip can cut this one short; that is fine.
    trip.ready.catch(() => {});
    trip.finished.catch(() => {}).then(() => {
      if (current === trip) delete root.dataset.way;
    });
  });
}
