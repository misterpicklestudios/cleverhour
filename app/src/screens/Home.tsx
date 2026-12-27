import { useEffect, useState } from "preact/hooks";
import { pointsFor } from "../../../shared/ranking";
import { msToMidnight, type Day } from "../../../shared/days";
import { APP_NAME, GAME_NAMES, type GameId } from "../config/app";
import { needsHomeScreen } from "../core/device";
import { refresh } from "../core/ranking";
import { dayText, share } from "../core/share";
import { currentStreak, getPlay, go, nextGame, store } from "../core/store";
import { installUpdate } from "../core/update";
import { activeGames, dial } from "../games/registry";
import { t } from "../i18n/en";
import { Icon } from "../ui/Icon";

const longDate = (day: Day) =>
  new Intl.DateTimeFormat(t.locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );

export function Home() {
  const { today } = store;
  const games = activeGames(today);
  const doneCount = games.filter((g) => getPlay(today, g.id)?.status === "done").length;
  const allDone = doneCount === games.length;
  const next = nextGame();
  const points = games.reduce((sum, g) => sum + pointsFor(g.id, getPlay(today, g.id)?.score ?? 0), 0);
  const { days, full } = currentStreak();

  return (
    <main class="home">
      <header>
        <div>
          <h1>{APP_NAME}</h1>
          <p>{longDate(today)}</p>
        </div>
        {days > 0 && (
          <button class="streak" aria-label={`${t.home.streakLabel(days, full)} ${t.badges.title}`} onClick={() => go({ name: "badges" })}>
            <Icon name={full ? "star" : "flame"} size={18} />
            {t.home.streak(days)}
          </button>
        )}
      </header>

      {store.update?.state === "ready" && <button class="update" onClick={installUpdate}>{t.home.update(store.update.version)}</button>}
      {store.update?.state === "failed" && <a class="update" href={store.update.apk} target="_blank" rel="noopener">{t.home.updateByHand(store.update.version)}</a>}

      <div class="dial-area">
        <div class="dial">
          {dial.map((id) => <Quarter key={id} id={id} />)}
          <Hand to={allDone ? null : (next?.id ?? null)} />
          <div class={`hub ${allDone ? "all" : ""}`}><strong>{allDone ? points : `${doneCount}/${games.length}`}</strong><span>{allDone ? t.home.points : t.home.done}</span></div>
        </div>
      </div>

      <div class="action">
        {!store.canSave && <p class="warn" role="alert">{t.home.noSave}</p>}
        {allDone ? (
          <>
            <p class="line">{t.home.allDone}</p>
            <ShareDay big />
            <Countdown />
          </>
        ) : (
          next && (
            <>
              <p class="line">{getPlay(today, next.id) ? t.home.waiting : doneCount ? t.home.upNext : t.home.fresh}</p>
              <button class={`big game-${next.id}`} onClick={() => go({ name: "game", gameId: next.id, date: today })}>
                {(getPlay(today, next.id) ? t.home.resume : t.home.play)(GAME_NAMES[next.id])}
              </button>
              {doneCount > 0 && <ShareDay />}
            </>
          )
        )}
        {needsHomeScreen && <p class="hint">{t.home.addToHome}</p>}
      </div>
    </main>
  );
}

const ANGLES: Record<GameId, number> = { "on-this-day": -45, "deep-cut": 45, solitaire: 135, five: 225 };
let pointed = -45;

/** The hand of the dial points at the game that is up next, and swings there when you come back. */
function Hand({ to }: { to: GameId | null }) {
  const [angle, setAngle] = useState(pointed);
  useEffect(() => {
    if (!to) return;
    // The short way around.
    const turn = ((ANGLES[to] - pointed + 540) % 360) - 180;
    pointed += turn;
    const timer = setTimeout(() => setAngle(pointed), 260);
    return () => clearTimeout(timer);
  }, [to]);
  return <i class={`hand ${to ? "" : "rests"}`} style={{ "--angle": `${angle}deg` }} aria-hidden="true" />;
}

/** Your day as a message, without answers. */
function ShareDay({ big = false }: { big?: boolean }) {
  const [copied, setCopied] = useState(false);
  // The place has to be known before the tap, because sharing has to start during it.
  useEffect(() => void refresh(store.today), []);
  return (
    <button class={big ? "big" : "quiet"} onClick={async () => setCopied((await share(dayText(store.today))) === "copied")}>
      <Icon name="share" size={20} />{copied ? t.share.copied : big ? t.share.day : t.share.soFar}
    </button>
  );
}

function Quarter({ id }: { id: GameId }) {
  const { today } = store;
  const game = activeGames(today).find((g) => g.id === id);
  const name = <span class="name">{GAME_NAMES[id]}</span>;

  if (!game)
    return (
      <div class="quarter none">
        <Icon name={id} size={30} />
        {name}
        <span class="state">{t.home.none}</span>
      </div>
    );

  const play = getPlay(today, id);
  const puzzle = game.load(today);
  const status = play?.status ?? "new";
  const fill = status === "playing" ? game.progress(puzzle, play!.state) : 0;
  return (
    <button
      class={`quarter game-${id} ${status}`}
      style={{ "--fill": `${Math.round(fill * 100)}%` }}
      onClick={() => go({ name: "game", gameId: id, date: today })}
    >
      <Icon name={id} size={30} />
      {name}
      <span class="state">
        <Icon name={status === "done" ? "check" : status === "playing" ? "half" : "empty"} size={14} />
        {play ? game.summary(puzzle, play.state) : t.home.isNew}
      </span>
    </button>
  );
}

function Countdown() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.ceil(msToMidnight(now) / 60_000);
  return <p class="countdown">{t.home.next(Math.floor(minutes / 60), minutes % 60)}</p>;
}
