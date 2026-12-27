import { App } from "@capacitor/app";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { store } from "./store";

const native = Capacitor.isNativePlatform();
const quiet = () => {};

/** Browsers on iPhone cannot vibrate, so the setting only shows in the Android app. */
export const canVibrate = native;

/** iPhone or iPad in a browser tab, not yet on the Home Screen. iPads call themselves a Mac. */
export const needsHomeScreen = (() => {
  if (native) return false;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return apple && !matchMedia("(display-mode: standalone)").matches && !(navigator as { standalone?: boolean }).standalone;
})();

/** Web version only: asks the browser to keep the saved progress. */
export function setUpWeb() {
  if (native) return;
  document.addEventListener("touchstart", quiet, { passive: true }); // Safari needs this for :active styles
  navigator.storage?.persist?.().catch(quiet);
}

export function buzz(kind: "tap" | "good" | "bad") {
  if (!store.settings.vibration || !native) return;
  if (kind === "tap") Haptics.impact({ style: ImpactStyle.Light }).catch(quiet);
  else
    Haptics.notification({ type: kind === "good" ? NotificationType.Success : NotificationType.Error }).catch(quiet);
}

/** Status bar: matching color on the web, readable icons on Android. */
export function setBars(darkScreen: boolean) {
  const color = getComputedStyle(document.documentElement).backgroundColor;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  if (native) SystemBars.setStyle({ style: darkScreen ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(quiet);
}

export function listenToBackButton() {
  if (!native) return;
  App.addListener("backButton", () => {
    const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
    if (dialog) dialog.close();
    else if (store.route.name === "home") App.exitApp();
    else history.back();
  });
}
