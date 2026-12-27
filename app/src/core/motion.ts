import { store } from "./store";

const system = matchMedia("(prefers-reduced-motion: reduce)");
/** The phone asks for less motion. */
export const phoneIsCalm = () => system.matches;
export const calm = () => (store.settings.motion === "system" ? system.matches : store.settings.motion === "off");
export const watchMotion = (listener: () => void) => system.addEventListener("change", listener);
