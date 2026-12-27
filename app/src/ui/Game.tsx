import type { ComponentChildren } from "preact";
import type { Day } from "../../../shared/days";
import { GAME_NAMES } from "../config/app";
import { useEffect } from "preact/hooks";
import { isActiveDay, pointsFor } from "../../../shared/ranking";
import type { GameId } from "../config/app";
import { refresh } from "../core/ranking";
import { ordinal } from "../core/words";
import { back, getPlay, goNext, nextGame, store } from "../core/store";
import { t } from "../i18n/en";
import { Icon } from "./Icon";

interface BarProps {
  title: string;
  sub?: ComponentChildren;
  onHelp?: () => void;
}

export const GameBar = ({ title, sub, onHelp }: BarProps) => (
  <header class="bar">
    <button class="round" aria-label={t.back} onClick={back}><Icon name="back" /></button>
    <div>
      <h1>{title}</h1>
      {sub != null && <p>{sub}</p>}
    </div>
    {onHelp ? <button class="round" aria-label={t.help} onClick={onHelp}>?</button> : <span class="round" style="visibility: hidden" />}
  </header>
);

/** After a game: the next one of today, or back to the dial. */
export function NextButton({ date, gameId }: { date: Day; gameId: GameId }) {
  return <><RankLine date={date} gameId={gameId} /><Onward date={date} /></>;
}

/** The small reward after a game: your place among everybody who finished it. */
function RankLine({ date, gameId }: { date: Day; gameId: GameId }) {
  const play = getPlay(date, gameId);
  const { status } = store.ranking;
  useEffect(() => void refresh(date), [date]);
  if (!store.api || play?.mode !== "daily" || status === "off") return null;
  if (status === "ask")
    return isActiveDay(date, Date.now()) ? <button class="invite" onClick={() => goNext({ name: "account" })}><Icon name="ranking" size={22} />{t.ranking.invite}</button> : null;
  const place = play.standing;
  if (!place) return play.sent ? null : <p class="rank wait">{navigator.onLine ? t.ranking.sending : t.ranking.waiting}</p>;
  return (
    <button class="rank" onClick={() => goNext({ name: "ranking" })}>
      <strong>{t.ranking.place(ordinal(place.rank), place.players)}</strong>
      <span>{t.ranking.plus(pointsFor(gameId, play.score ?? 0))}</span>
    </button>
  );
}

function Onward({ date }: { date: Day }) {
  const next = date === store.today ? nextGame() : undefined;
  if (!next) return <button class="big" onClick={back}>{t.toToday}</button>;
  return (
    <>
      <button class={`big game-${next.id}`} onClick={() => goNext({ name: "game", gameId: next.id, date })}>
        {t.next(GAME_NAMES[next.id])}
      </button>
      <button class="quiet" onClick={back}>{t.toToday}</button>
    </>
  );
}
