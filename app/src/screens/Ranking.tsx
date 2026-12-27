import { useEffect, useRef, useState } from "preact/hooks";
import type { Board, BoardRow, Group, Mode, Range } from "../../../shared/ranking";
import { GAME_NAMES, type GameId } from "../config/app";
import { loadBoard, messageOf, report, type ApiError } from "../core/ranking";
import { leaveGroup, loadGroups } from "../core/groups";
import { go, remember, store } from "../core/store";
import { ordinal } from "../core/words";
import { dial, gameById } from "../games/registry";
import { t } from "../i18n/en";
import { Icon } from "../ui/Icon";
import { Choice, Face, Page } from "../ui/Page";

const r = t.ranking;
const RANGES: Range[] = ["today", "week", "all"];
type Kind = "daily" | "infinite" | "group";
const KINDS: Kind[] = ["daily", "infinite", "group"];
/** The kind of board stays while you look at other screens. */
let lastKind: Kind = "daily";
const BOARDS: ("all" | GameId)[] = ["all", ...dial];
type Pick = GameId | "all";
const nameOf = (game: Pick) => (game === "all" ? r.all : GAME_NAMES[game]);

/** Boards seen before show at once, while the newest version is on its way. */
const seen = new Map<string, Board>();

export function Ranking() {
  const { ranking, api, groups, route } = store;
  const [chosen, setGame] = useState<Pick>("all");
  const [range, setRange] = useState<Range>("today");
  const [kind, setKind] = useState<Kind>((route.name === "ranking" && route.board) || lastKind);
  lastKind = kind;
  const mode: Mode = kind === "infinite" ? "infinite" : "daily";
  // A run belongs to one game, so there is no board of all games together.
  const game: Pick = mode === "infinite" && chosen === "all" ? dial[0] : chosen;
  const group = kind === "group" ? (groups.find((g) => g.id === store.group) ?? groups[0]) : undefined;
  const noGroup = kind === "group" && !group;
  const id = ranking.status === "on" ? ranking.id : null;
  const key = `${store.today}/${kind}/${game}/${range}/${group?.id}/${id}`;
  const [shown, setShown] = useState<{ key: string; board: Board } | null>(null);
  const [problem, setProblem] = useState("");
  const [round, setRound] = useState(0);
  const [player, setPlayer] = useState<BoardRow | null>(null);
  const help = useRef<HTMLDialogElement>(null);

  useEffect(() => void loadGroups(), [id]);
  useEffect(() => {
    if (!api || noGroup) return;
    let current = true;
    const known = seen.get(key);
    if (known) setShown({ key, board: known });
    setProblem("");
    loadBoard(mode, game, range, group?.id ?? null).then(
      (board) => {
        seen.set(key, board);
        if (current) setShown({ key, board });
      },
      (error) => current && !known && setProblem((error as ApiError).code === "offline" ? r.offline : messageOf(error)),
    );
    return () => void (current = false);
  }, [api, key, round, noGroup]);

  // While another board loads, the previous one stays, a little faded.
  const board = shown?.board;
  const waiting = shown?.key !== key;
  const podium = board && board.players >= 3 ? board.rows.slice(0, 3) : [];
  const best = board?.rows[0]?.points ?? 0;
  const row = (line: BoardRow) => <Row key={line.id} row={line} mode={mode} game={game} range={range} best={best} mine={line.id === id} onOpen={() => setPlayer(line)} />;

  return (
    <Page
      title={r.title}
      kind="ranking"
      aside={api && (
        <button class={`me-pill ${id === null ? "join" : ""}`} onClick={() => go({ name: "account" })}>
          {ranking.status === "on" ? <><Face id={ranking.id} name={ranking.name} /><span class="cut-off">{ranking.name}</span></> : r.join}
        </button>
      )}
      head={api && (
        <>
          <Choice name="kind" label={r.kind} value={kind} options={KINDS.map((v) => [v, r.kinds[v]])} onPick={setKind} />
          {kind === "group" && group && (
            <div class="scopes" role="group" aria-label={r.scope}>
              {groups.map((g) => <button key={g.id} aria-pressed={g === group} onClick={() => remember("group", g.id)}>{g.name}</button>)}
              <button class="add" onClick={() => go({ name: "groups" })}><Icon name="people" size={20} />{r.manage}</button>
            </div>
          )}
        </>
      )}
    >
      {!api ? <p class="empty">{r.noServer}</p> : noGroup ? (
        <div class="empty">
          <Icon name="people" size={48} />
          <p>{t.groups.text}</p>
          <button class="big" onClick={() => go({ name: "groups" })}>{t.groups.start}</button>
        </div>
      ) : (
        <>
          <Choice name="range" label={r.period} value={range} options={RANGES.map((v) => [v, r.ranges[v]])} onPick={setRange} />
          <div class="chips" role="radiogroup" aria-label={r.game}>
            {BOARDS.filter((value) => value !== "all" || mode !== "infinite").map((value) => (
              <label key={value} class={`${value === "all" ? "" : `game-${value}`} ${game === value ? "wide" : ""}`}>
                <input type="radio" name="game" checked={game === value} onChange={() => setGame(value)} aria-label={nameOf(value)} />
                <span><Icon name={value === "all" ? "star" : value} size={22} /><b>{nameOf(value)}</b></span>
              </label>
            ))}
          </div>

          <p class="explains">{r.explains[mode][range]}</p>

          {problem ? (
            <div class="empty"><p>{problem}</p><button class="quiet" onClick={() => setRound(round + 1)}>{r.retry}</button></div>
          ) : !board ? (
            <div class="empty" aria-busy="true"><span class="sr">{t.loading}</span></div>
          ) : !board.players && !waiting ? (
            <p class="empty">{r.empty[mode]}</p>
          ) : (
            <div class={`standing ${waiting ? "waits" : ""}`} aria-busy={waiting}>
              {podium.length > 0 && (
                <ol class="podium" key={shown!.key}>
                  {podium.map((line, i) => (
                    <li key={line.id} class={`step${i + 1}`}>
                      <button onClick={() => setPlayer(line)}>
                        <Face id={line.id} name={line.name} big />
                        <b class="cut-off">{line.name}</b>
                        {line.id === id && <small>{r.you}</small>}
                        <span class="block"><strong>{line.points}</strong><small>{ordinal(line.rank)}</small></span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
              <ol class="board-list">
                {board.rows.slice(podium.length).map(row)}
                {board.around.length > 0 && <li class="gap" aria-hidden="true">···</li>}
                {board.around.map(row)}
              </ol>
              {!!board.waiting?.length && <p class="waiting">{r.notYetNames(board.waiting)}</p>}
            </div>
          )}
          <button class="quiet" onClick={() => help.current?.showModal()}>{r.how}</button>
          {player && <PlayerCard key={player.id} row={player} mode={mode} game={game} range={range} mine={player.id === id} group={group} onClose={() => setPlayer(null)} onRemoved={() => { seen.clear(); setRound(round + 1); }} />}
          <dialog ref={help} class="sheet" aria-labelledby="how">
            <h2 id="how" tabIndex={-1} autofocus>{r.how}</h2>
            <dl>{dial.map((id) => <div key={id} class={`game-${id}`}><dt><Icon name={id} size={22} />{GAME_NAMES[id]}</dt><dd>{r.rules[id]}</dd></div>)}</dl>
            {r.howText.map((line) => <p key={line}>{line}</p>)}
            <button class="big" onClick={() => help.current?.close()}>{t.close}</button>
          </dialog>
        </>
      )}
    </Page>
  );
}

const detailOf = (row: BoardRow, mode: Mode, game: Pick) =>
  row.score === null || game === "all" ? null : mode === "infinite" ? t.infinite.count[game](row.score) : game === "on-this-day" ? null : gameById(game).scoreLabel(row.score);

function Row({ row, mode, game, best, mine, onOpen }: { row: BoardRow; mode: Mode; game: Pick; range: Range; best: number; mine: boolean; onOpen: () => void }) {
  const detail = detailOf(row, mode, game);
  return (
    <li class={mine ? "mine" : ""}>
      <button onClick={onOpen}>
        <span class="place">{row.rank}</span>
        <Face id={row.id} name={row.name} />
        <span class="who">
          <span class="cut-off">{row.name}{mine ? ` (${r.you})` : ""}</span>
          {game === "all"
            ? <span class="bar-line" aria-hidden="true">{dial.filter((id) => row.parts[id]).map((id) => <i key={id} class={`game-${id}`} style={{ width: `${best ? ((row.parts[id] ?? 0) / best) * 100 : 0}%` }} />)}</span>
            : detail && <small>{detail}</small>}
        </span>
        <strong>{row.points}</strong>
      </button>
    </li>
  );
}

/** One player, up close. */
function PlayerCard({ row, mode, game, range, mine, group, onClose, onRemoved }: { row: BoardRow; mode: Mode; game: Pick; range: Range; mine: boolean; group?: Group; onClose: () => void; onRemoved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);
  // Let the sheet slide away before it is gone.
  const close = () => setTimeout(onClose, 260);
  const detail = detailOf(row, mode, game);
  return (
    <dialog ref={dialog} class="sheet player" onClose={close} onClick={(e) => e.target === dialog.current && dialog.current?.close()} aria-labelledby="player-name">
      <Face id={row.id} name={row.name} big />
      <h2 id="player-name" tabIndex={-1} autofocus>{row.name}</h2>
      <p>{r.at(ordinal(row.rank), row.points)}{detail && <><br />{detail}</>}</p>
      {game === "all" && (
        <ul>{dial.map((id) => {
          const points = row.parts[id];
          const share = range === "today" ? points ?? 0 : (100 * (points ?? 0)) / Math.max(1, ...Object.values(row.parts));
          return <li key={id} class={`game-${id}`}><Icon name={id} size={22} /><span>{GAME_NAMES[id]}</span><i><i style={{ width: `${share}%` }} /></i><b>{points ?? (range === "today" ? r.notYet : 0)}</b></li>;
        })}</ul>
      )}
      <button class="big" onClick={() => dialog.current?.close()}>{t.done}</button>
      {store.ranking.status === "on" && !mine && <button class="quiet" disabled={done} onClick={() => report(row.id).then(() => setDone(true), () => {})}>{done ? r.reported : r.report}</button>}
      {group?.owner && !mine && <button class="quiet" onClick={() => leaveGroup(group.id, row.id).then(() => { dialog.current?.close(); onRemoved(); }, () => {})}>{t.groups.remove}</button>}
    </dialog>
  );
}
