import "@fontsource-variable/gabarito";
import { Component, render, type ComponentChildren } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { APP_NAME } from "./config/app";
import { calm, watchMotion } from "./core/motion";
import { loadOptions, watchLogin } from "./core/account";
import { watchRanking } from "./core/ranking";
import { listenToBackButton, setBars, setUpWeb } from "./core/device";
import { watchUpdates } from "./core/update";
import { checkBadges } from "./core/badges";
import { allPlays, checkDay, openTab, start, store, touch, useStore } from "./core/store";
import { gameById } from "./games/registry";
import { t } from "./i18n/en";
import { Home } from "./screens/Home";
import { Badges, BadgeToast } from "./screens/Badges";
import { Groups } from "./screens/Groups";
import { Infinite, RunScreen } from "./screens/Infinite";
import { Account } from "./screens/Account";
import { SavePrompt } from "./screens/SavePrompt";
import { Ranking } from "./screens/Ranking";
import { Credits, Settings } from "./screens/Settings";
import { Icon } from "./ui/Icon";
import { moveIn } from "./core/move";
import { setUpTravel } from "./core/travel";
import "./styles.css";

document.title = APP_NAME;

class Guard extends Component<{ children: ComponentChildren }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main class="page center">
        <h1>{t.error.title}</h1>
        <p>{t.error.text}</p>
        <button class="big" onClick={() => location.reload()}>{t.error.retry}</button>
      </main>
    );
  }
}

function Root() {
  const { ready, route, settings } = useStore();
  const systemDark = matchMedia("(prefers-color-scheme: dark)");

  // Before painting, so a transition sees the right colors.
  useLayoutEffect(() => {
    const apply = () => {
      const dark = settings.theme === "dark" || (settings.theme === "system" && systemDark.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      const playing = route.name === "game" || route.name === "run";
      document.documentElement.dataset.screen = playing ? route.gameId : "paper";
      setBars(dark || playing);
    };
    apply();
    systemDark.addEventListener("change", apply);
    return () => systemDark.removeEventListener("change", apply);
  }, [settings.theme, route]);

  document.documentElement.dataset.motion = calm() ? "off" : "on";

  if (!ready) return <main class="page center"><p>{t.loading}</p></main>;
  if (route.name === "game") {
    const { Screen } = gameById(route.gameId);
    return <Screen key={`${route.date}/${route.gameId}`} date={route.date} />;
  }
  if (route.name === "credits") return <Credits />;
  if (route.name === "account") return <Account />;
  if (route.name === "badges") return <Badges />;
  if (route.name === "groups") return <Groups />;
  if (route.name === "run") return <RunScreen gameId={route.gameId} />;
  return (
    <>
      {route.name === "home" ? <Home /> : route.name === "infinite" ? <Infinite /> : route.name === "ranking" ? <Ranking /> : <Settings />}
      <SavePrompt />
      <nav class="tabs">
        {(["home", "infinite", "ranking", "settings"] as const).map((name) => (
          <button key={name} aria-current={route.name === name ? "page" : undefined} onClick={() => openTab(name)}><span class="tab-icon"><Icon name={name} /></span>{t.nav[name]}</button>
        ))}
      </nav>
    </>
  );
}

const Toasts = () => {
  useStore();
  return <BadgeToast />;
};

render(<Guard><Root /><Toasts /></Guard>, document.getElementById("app")!);
moveIn().then(start).then(() => {
  watchRanking();
  // Badges for everything played before badges existed.
  if (!Object.keys(store.badges).length) checkBadges(allPlays());
  watchLogin();
  void loadOptions();
});
watchMotion(touch);
listenToBackButton();
setUpTravel();
setUpWeb();
watchUpdates();
setInterval(checkDay, 5_000);
document.addEventListener("visibilitychange", () => document.hidden || checkDay());
