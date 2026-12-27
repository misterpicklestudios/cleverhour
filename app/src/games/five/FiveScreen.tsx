import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  isAllowed, isOver, isSolved, letterMarks, markGuess, MAX_GUESSES, WORD_LENGTH, wordFor, type Mark,
} from "../../../../shared/five";
import { GAME_NAMES } from "../../config/app";
import { buzz } from "../../core/device";
import { calm } from "../../core/motion";
import { getPlay, markHelpSeen, putState, store } from "../../core/store";
import { t } from "../../i18n/en";
import { GameBar, NextButton } from "../../ui/Game";
import { Icon } from "../../ui/Icon";
import type { GameScreenProps } from "../types";
import type { FiveState } from ".";
import "./five.css";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const REVEAL_MS = 5 * 130 + 260;

export function FiveScreen({ date, round }: GameScreenProps) {
  const answer = (round?.puzzle as string | undefined) ?? wordFor(date);
  const { guesses } = ((round ? round.state : getPlay(date, "five")?.state) as FiveState | undefined) ?? { guesses: [] };
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<{ text: string; id: number } | null>(null);
  const [revealing, setRevealing] = useState(-1);
  const help = useRef<HTMLDialogElement>(null);
  const over = isOver(guesses, answer);
  const busy = revealing >= 0;

  // The keyboard and the result wait until the tiles have turned.
  const shown = busy ? guesses.slice(0, -1) : guesses;
  const known = letterMarks(shown, answer);

  useEffect(() => {
    if (!store.helpSeen.includes("five")) help.current?.showModal();
  }, []);

  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => {
      setRevealing(-1);
      if (over) buzz(isSolved(guesses, answer) ? "good" : "bad");
    }, calm() ? 0 : REVEAL_MS);
    return () => clearTimeout(timer);
  }, [revealing]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 1800);
    return () => clearTimeout(timer);
  }, [note]);

  const complain = (text: string) => {
    buzz("bad");
    setNote({ text, id: Date.now() });
  };

  const press = (k: string) => {
    if (over || busy) return;
    if (k === "enter") {
      if (draft.length < WORD_LENGTH) return complain(t.five.short);
      if (!isAllowed(draft)) return complain(t.five.unknown);
      setRevealing(guesses.length);
      const next = { guesses: [...guesses, draft] } satisfies FiveState;
      if (round) round.put(next);
      else putState(date, "five", next);
      setDraft("");
    } else if (k === "erase") {
      setDraft(draft.slice(0, -1));
    } else if (draft.length < WORD_LENGTH) {
      buzz("tap");
      setDraft(draft + k);
    }
    setNote(null);
  };

  // Layout effect, so fast typing always sees the latest letters.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || help.current?.open) return;
      const onButton = event.target instanceof HTMLButtonElement;
      if (event.key === "Enter" && !(onButton && !(event.target as HTMLElement).dataset.key)) {
        event.preventDefault();
        press("enter");
      } else if (event.key === "Backspace") press("erase");
      else if (/^[a-z]$/i.test(event.key)) press(event.key.toLowerCase());
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const last = shown[shown.length - 1];
  const announce = last
    ? `${last}: ${markGuess(last, answer).map((m, i) => `${last[i]} ${t.five.marks[m]}`).join(", ")}`
    : "";

  return (
    <main class={`game game-five five ${over && !busy ? "done" : ""}`}>
      <GameBar
        title={GAME_NAMES.five}
        sub={
          round ? round.sub : over && !busy
            ? isSolved(guesses, answer)
              ? t.five.solvedShort(guesses.length)
              : t.five.missedShort
            : t.five.progress(Math.min(shown.length + 1, MAX_GUESSES), MAX_GUESSES)
        }
        onHelp={() => help.current?.showModal()}
      />

      <div class="board-area">
        <div class="board">
          {Array.from({ length: over && !busy ? guesses.length : MAX_GUESSES }, (_, row) => {
            const typed = row === guesses.length && !busy;
            const word = guesses[row] ?? (typed ? draft : "");
            const marks = row < guesses.length ? markGuess(word, answer) : [];
            return (
              <div class={`row ${typed && note ? "shake" : ""}`} key={typed && note ? note.id : row}>
                {Array.from({ length: WORD_LENGTH }, (_, i) => (
                  <Tile key={i} letter={word[i]} mark={marks[i]} turning={row === revealing} index={i} />
                ))}
              </div>
            );
          })}
        </div>
        {note && <p class="note" role="alert">{note.text}</p>}
      </div>
      <p class="sr" aria-live="polite">{announce}</p>

      {over && !busy ? (
        <Result solved={isSolved(guesses, answer)} count={guesses.length} answer={answer} footer={round ? round.footer : <NextButton date={date} gameId="five" />} />
      ) : (
        <div class="keys">
          {ROWS.map((letters, r) => (
            <div class="key-row" key={letters}>
              {r === 2 && <button class="key wide" data-key="enter" onClick={() => press("enter")}>{t.five.enter}</button>}
              {[...letters].map((k) => (
                <button
                  key={k}
                  class={`key ${known[k] ?? ""}`}
                  data-key={k}
                  aria-label={known[k] ? `${k}, ${t.five.marks[known[k]]}` : k}
                  onClick={() => press(k)}
                >
                  {k}
                </button>
              ))}
              {r === 2 && (
                <button class="key wide" data-key="erase" aria-label={t.five.erase} onClick={() => press("erase")}>
                  <Icon name="erase" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <dialog ref={help} class="sheet" onClose={() => markHelpSeen("five")} aria-labelledby="five-help">
        <h2 id="five-help">{t.five.help.title}</h2>
        <p>{t.five.help.intro}</p>
        <ul>
          <li><Tile letter="a" mark="hit" index={0} />{t.five.help.hit}</li>
          <li><Tile letter="s" mark="near" index={0} />{t.five.help.near}</li>
          <li><Tile letter="r" mark="miss" index={0} />{t.five.help.miss}</li>
        </ul>
        <p>{t.five.help.note}</p>
        <button class="big" onClick={() => help.current?.close()}>{t.close}</button>
      </dialog>
    </main>
  );
}

interface TileProps {
  letter?: string;
  mark?: Mark;
  turning?: boolean;
  index: number;
}

const Tile = ({ letter, mark, turning, index }: TileProps) => (
  <span
    class={`tile ${mark ?? (letter ? "typed" : "")} ${turning ? "turn" : ""}`}
    style={turning ? { animationDelay: `${index * 130}ms` } : undefined}
  >
    {letter}
  </span>
);

function Result({ solved, count, answer, footer }: { solved: boolean; count: number; answer: string; footer: ComponentChildren }) {
  return (
    <section class="panel result">
      <h2>{solved ? t.five.praise[count - 1] : t.five.lost}</h2>
      {solved ? (
        <p>{t.five.solved(count)}</p>
      ) : (
        <p>{t.five.answer} <strong>{answer.toUpperCase()}</strong>.</p>
      )}
      {footer}
    </section>
  );
}
