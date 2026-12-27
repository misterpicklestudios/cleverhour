import { useEffect, useState } from "preact/hooks";
import { endlessPuzzle, type Fact } from "../../../shared/endless";
import { GAME_NAMES, type GameId } from "../config/app";
import { nextRound, putRound, resultOf, sendBest, startRun, type LiveRun } from "../core/endless";
import { runText, share } from "../core/share";
import { back, go, remember, store } from "../core/store";
import { ordinal } from "../core/words";
import { dial, gameById } from "../games/registry";
import { t } from "../i18n/en";
import { Icon } from "../ui/Icon";
import { Page } from "../ui/Page";

const n = t.infinite;

export function Infinite() {
  return (
    <Page title={n.title} kind="infinite">
      <p>{n.text}</p>
      {dial.map((id) => {
        const run = store.runs[id];
        const now = run && resultOf(id, run);
        const busy = now && !now.over && (now.count > 0 || run.live !== undefined || run.rounds.length > 0);
        const best = store.best[id];
        return (
          <button key={id} class={`run-card game-${id} ${busy ? "busy" : ""}`} onClick={() => { startRun(id); go({ name: "run", gameId: id }); }}>
            <Icon name={id} size={32} />
            <span class="about"><b>{GAME_NAMES[id]}</b><span>{busy ? n.resume(now.points) : n.rules[id]}</span></span>
            {best && <span class="best"><b>{best.points}</b><small>{n.best}</small></span>}
          </button>
        );
      })}
      <button class="quiet" onClick={() => go({ name: "ranking", board: "infinite" })}>{n.board}</button>
    </Page>
  );
}

export function RunScreen({ gameId }: { gameId: GameId }) {
  const run = store.runs[gameId];
  // Opened without a run, for example after a restart.
  useEffect(() => void (run || startRun(gameId)), []);
  if (!run) return null;
  const { Screen } = gameById(gameId);
  const result = resultOf(gameId, run);
  const index = run.rounds.length;
  const puzzle = gameId === "deep-cut" ? (i: number) => endlessPuzzle("deep-cut", run, i) : endlessPuzzle(gameId, run, index);
  // A leap year, so that February 29 exists.
  const date = gameId === "on-this-day" ? `2024-${(puzzle as Fact).date}` : run.day;
  const footer = result.over
    ? <RunOver id={gameId} run={run} />
    : <><p class="rank wait">{n.soFar(result.points)}</p><button class="big" onClick={() => nextRound(gameId)}>{n.next[gameId]}</button><button class="quiet" onClick={back}>{n.pause}</button></>;
  return (
    <Screen
      key={`${run.seed}/${index}`}
      date={date}
      round={{ puzzle, state: run.live, put: (state) => putRound(gameId, { seed: run.seed, index }, state), day: run.day, footer, sub: n.sub[gameId](result.points, result.left, index + 1) }}
    />
  );
}

function RunOver({ id, run }: { id: GameId; run: LiveRun }) {
  const { points, count } = resultOf(id, run);
  const best = store.best[id];
  const record = points > run.toBeat;
  const [copied, setCopied] = useState(false);
  useEffect(() => void sendBest(), []);
  return (
    <>
      <div class="rank">
        <strong>{t.points(points)}</strong>
        <span>{record ? (run.toBeat ? n.record(run.toBeat) : n.first) : n.toBeat(best?.points ?? run.toBeat)}{record && best?.rank ? `, ${t.ranking.place(ordinal(best.rank), best.players ?? best.rank)}` : ""}</span>
      </div>
      <button class="big" onClick={() => startRun(id)}>{n.again}</button>
      <div class="pair">
        <button class="quiet" onClick={async () => setCopied((await share(runText(id, points, n.count[id](count)))) === "copied")}>{copied ? t.share.copied : t.share.button}</button>
        <button class="quiet" onClick={() => { remember("runs", { ...store.runs, [id]: undefined }); back(); }}>{n.stop}</button>
      </div>
    </>
  );
}
