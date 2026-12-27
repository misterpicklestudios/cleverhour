import { useRef, useState } from "preact/hooks";
import { FIRST_YEAR, sourceUrl, storyFor, yearScore, type Story } from "../../../../shared/on-this-day";
import { GAME_NAMES } from "../../config/app";
import { buzz } from "../../core/device";
import { getPlay, putState } from "../../core/store";
import { t } from "../../i18n/en";
import { GameBar, NextButton } from "../../ui/Game";
import { Rolling } from "../../ui/Rolling";
import type { GameScreenProps } from "../types";
import type { OnThisDayState } from ".";
import "./on-this-day.css";

export function OnThisDayScreen({ date, round }: GameScreenProps) {
  const story = (round?.puzzle as Story | undefined) ?? storyFor(date)!;
  const saved = (round ? round.state : getPlay(date, "on-this-day")?.state) as OnThisDayState | undefined;
  const lastYear = Number((round?.day ?? date).slice(0, 4)) - 1;
  const [year, setYear] = useState(1800);
  const move = (by: number) => setYear((y) => Math.min(lastYear, Math.max(FIRST_YEAR, y + by)));
  const [month, day] = new Intl.DateTimeFormat(t.locale, { month: "long", day: "numeric", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00Z`))
    .split(" ");
  const off = saved ? Math.abs(saved.guess - story.y) : 0;

  /** The year only rolls right after the guess, not when coming back. */
  const fresh = useRef(false);
  const lock = () => {
    fresh.current = true;
    const state = { guess: year } satisfies OnThisDayState;
    if (round) round.put(state);
    else putState(date, "on-this-day", state);
    buzz(Math.abs(year - story.y) <= 10 ? "good" : "tap");
  };

  return (
    <main class="game game-on-this-day otd">
      <GameBar title={GAME_NAMES["on-this-day"]} sub={round?.sub} />
      <div class="scroll">
        <article class="leaf">
          <div class="date" aria-hidden="true"><span>{month}</span><strong>{day}</strong></div>
          <p class="story">{story.t}</p>
          {saved && (
            <div class="reveal" role="status">
              <div class="won">
                <strong class="year"><Rolling from={fresh.current ? saved.guess : story.y} to={story.y} /></strong>
                <span class="points">{t.points(yearScore(saved.guess, story.y))}</span>
              </div>
              <p>
                {t.onThisDay.yours(saved.guess)} {off ? t.onThisDay.off(off) : t.onThisDay.exact}
              </p>
              <a href={sourceUrl(story.s)} target="_blank" rel="noopener">{t.onThisDay.more}</a>
            </div>
          )}
        </article>
        {saved && !round && (
          <section class="more">
            <h2>{t.onThisDay.also(`${month} ${day}`)}</h2>
            <ul>
              {story.more.map(([when, text, source]) => (
                <li key={text}>
                  <strong>{when}</strong>
                  <a href={sourceUrl(source)} target="_blank" rel="noopener">{text}</a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <section class="panel">
        {saved ? round ? round.footer : (
          <NextButton date={date} gameId="on-this-day" />
        ) : (
          <>
            <h2><label for="year">{t.onThisDay.question}</label></h2>
            <div class="pick">
              <button aria-label={t.onThisDay.earlier} onClick={() => move(-1)}>−</button>
              <output for="year">{year}</output>
              <button aria-label={t.onThisDay.later} onClick={() => move(1)}>+</button>
            </div>
            <input
              id="year"
              type="range"
              min={FIRST_YEAR}
              max={lastYear}
              value={year}
              onInput={(e) => setYear(Number(e.currentTarget.value))}
            />
            <div class="ends" aria-hidden="true"><span>{FIRST_YEAR}</span><span>{lastYear}</span></div>
            <button class="big" onClick={lock}>{t.onThisDay.lock}</button>
          </>
        )}
      </section>
    </main>
  );
}
