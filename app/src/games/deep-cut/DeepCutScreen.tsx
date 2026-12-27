import { flushSync } from "preact/compat";
import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { MISSES } from "../../../../shared/endless";
import { judge, POINTS, promptsFor, rarer, SECONDS, totalPoints, type Prompt } from "../../../../shared/deep-cut";
import { GAME_NAMES } from "../../config/app";
import { buzz } from "../../core/device";
import { calm } from "../../core/motion";
import { getPlay, putState } from "../../core/store";
import { t } from "../../i18n/en";
import { GameBar, NextButton } from "../../ui/Game";
import { Icon } from "../../ui/Icon";
import type { GameScreenProps } from "../types";
import type { DeepCutState } from ".";
import { Sky } from "./Sky";
import "./deep-cut.css";

const c = t.deepCut;

export function DeepCutScreen({ date, round }: GameScreenProps) {
  const { answers, deadline } = ((round ? round.state : getPlay(date, "deep-cut")?.state) as DeepCutState | undefined) ?? { answers: [], deadline: null };
  // An infinite run has no last question; it ends after three misses.
  const endless = round?.puzzle as ((index: number) => Prompt) | undefined;
  const prompts = useMemo(() => {
    if (!endless) return promptsFor(date);
    const played = answers.map((_, i) => endless(i));
    return played.filter((p, i) => !judge(p, answers[i])).length >= MISSES ? played : [...played, endless(answers.length)];
  }, [date, answers.length, deadline === null]);
  // Coming back to a finished game goes straight to the score.
  const [finished, setFinished] = useState(answers.length === prompts.length);
  const [now, setNow] = useState(Date.now());
  /** Layers passed so far during a launch, or null when nothing flies. */
  const [flight, setFlight] = useState<number | null>(null);
  const [wrong, setWrong] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  const save = (state: DeepCutState) => (round ? round.put(state) : putState(date, "deep-cut", state));

  const ask = () => {
    // The keyboard only opens on iPhone when the field gets focus during the tap itself.
    flushSync(() => {
      setNow(Date.now());
      setWrong("");
      save({ answers, deadline: Date.now() + SECONDS * 1000 });
    });
    input.current?.focus();
  };

  const close = (text: string) => {
    input.current?.blur();
    setWrong("");
    if (text) setFlight(0);
    buzz(text ? "good" : "bad");
    save({ answers: [...answers, text], deadline: null });
  };

  /** Only an answer on the list counts. Anything else: keep trying while the clock runs. */
  const answer = () => {
    const text = input.current!.value.trim();
    if (!text || deadline === null) return;
    if (judge(prompts[answers.length], text)) return close(text);
    buzz("bad");
    setWrong(text);
    input.current!.value = "";
    input.current!.focus();
    input.current!.animate?.([{ transform: "none" }, { transform: "translateX(-9px)" }, { transform: "translateX(9px)" }, { transform: "none" }], { duration: calm() ? 0 : 260 });
  };

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      if (Date.now() < deadline) return setNow(Date.now());
      // A good answer that was typed but not sent yet still launches.
      const text = input.current?.value.trim() ?? "";
      close(judge(prompts[answers.length], text) ? text : "");
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [deadline]);

  const flying = flight !== null;
  useEffect(() => {
    if (deadline === null && !flying) next.current?.focus({ preventScroll: true });
  }, [deadline, flying]);

  if (finished) return <Score prompts={prompts} answers={answers} max={round ? null : prompts.length * 100} footer={round ? round.footer : <NextButton date={date} gameId="deep-cut" />} />;

  const asking = deadline !== null;
  const left = asking ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  const index = asking ? answers.length : answers.length - 1;
  const prompt = prompts[index];

  if (!prompt)
    return (
      <main class="game game-deep-cut cut">
        <GameBar title={GAME_NAMES["deep-cut"]} />
        <div class="intro">
          <h2>{c.title}</h2>
          <Tiers />
          <ul>{(round ? c.endlessRules : c.rules).map((rule) => <li key={rule}>{rule}</li>)}</ul>
          <p>{c.honest}</p>
        </div>
        <section class="panel">
          <p class="small">{c.clock}</p>
          <button class="big" onClick={ask}>{c.start}</button>
        </section>
      </main>
    );

  const verdict = asking ? null : judge(prompt, answers[index]);
  const last = answers.length === prompts.length;

  return (
    <main class="game game-deep-cut cut">
      <Sky tier={verdict?.tier ?? 0} fly={flying} onPass={setFlight} onArrive={() => setFlight(null)} />
      <GameBar title={GAME_NAMES["deep-cut"]} sub={round ? round.sub : c.question(index + 1, prompts.length)} />
      {!round && <ol class="steps" aria-hidden="true">
        {prompts.map((p, i) => {
          const tier = i < answers.length ? (judge(p, answers[i])?.tier ?? 0) : null;
          const hidden = flying && i === index;
          return <li key={p.q} class={tier === null || hidden ? (i === index ? "now" : "") : "done"} style={{ "--h": `${((tier ?? 0) / 6) * 100}%` }} />;
        })}
      </ol>}

      {asking ? (
        <>
          <h2 class="prompt" aria-live="polite">{prompt.q}</h2>
          <form class="ask" onSubmit={(e) => { e.preventDefault(); answer(); }}>
            <div class={`clock ${left <= 5 ? "low" : ""}`}>
              <span class="track"><span style={{ transform: `scaleX(${Math.max(0, (deadline - now) / 1000 / SECONDS)})` }} /></span>
              <strong role="timer" aria-label={c.seconds(left)}>{left}</strong>
            </div>
            <div class="type">
              <input
                ref={input}
                key={index}
                aria-label={c.label}
                placeholder={c.label}
                autocomplete="off"
                autocapitalize="off"
                autocorrect="off"
                spellcheck={false}
                enterkeyhint="go"
                maxLength={60}
                onInput={() => wrong && setWrong("")}
              />
              <button aria-label={c.submit}><Icon name="launch" /></button>
            </div>
            <div class="under">
              <p role="alert">{wrong && c.wrong(wrong)}</p>
              {!wrong && <button type="button" onClick={() => close("")}>{c.skip}</button>}
            </div>
          </form>
        </>
      ) : flying ? (
        <div class="climb" aria-hidden="true">
          <strong key={flight}>{flight ? POINTS[flight - 1] : 0}</strong>
          <span>{flight ? c.tiers[flight - 1] : verdict?.name}</span>
        </div>
      ) : (
        <section class="panel verdict" role="status">
          <div class="outcome">
            <strong class="big-points">{verdict?.points ?? 0}</strong>
            <div>
              <p class="tier">{verdict ? c.tiers[verdict.tier - 1] : c.late}</p>
              <p>{verdict ? verdict.name : c.lateText}</p>
            </div>
          </div>
          <p class="asked">{prompt.q}</p>
          {verdict?.tier !== 6 && <p class="rarer"><b>{c.rarer}</b> {rarer(prompt, verdict?.tier).join(", ")}</p>}
          <button ref={next} class="big" onClick={() => (last ? setFinished(true) : ask())}>{last ? c.results : c.nextQuestion}</button>
        </section>
      )}
    </main>
  );
}

const Tiers = () => (
  <ol class="tiers">
    {c.tiers.map((name, i) => (
      <li key={name} class={`l${i + 1}`}><span>{name}</span><b>{POINTS[i]}</b></li>
    )).reverse()}
  </ol>
);

function Score({ prompts, answers, max, footer }: { prompts: Prompt[]; answers: string[]; max: number | null; footer: ComponentChildren }) {
  return (
    <main class="game game-deep-cut cut">
      <GameBar title={GAME_NAMES["deep-cut"]} />
      <div class="total"><strong>{totalPoints(prompts, answers)}</strong><span>{max ? c.outOf(max) : c.launches(answers.filter((a, i) => judge(prompts[i], a)).length)}</span></div>
      <section class="panel list">
        <ul>
          {prompts.map((prompt, i) => {
            const verdict = judge(prompt, answers[i]);
            return (
              <li key={prompt.q}>
                <div>
                  <p class="q">{prompt.q}</p>
                  <p class="a">{verdict ? verdict.name : c.late}</p>
                  {verdict?.tier !== 6 && <p class="r">{c.rarer} {rarer(prompt, verdict?.tier).join(", ")}</p>}
                </div>
                <div class="mark">
                  <b class={`t${verdict?.tier ?? 0}`}>{verdict?.points ?? 0}</b>
                  {verdict && <span>{c.tiers[verdict.tier - 1]}</span>}
                </div>
              </li>
            );
          })}
        </ul>
        {footer}
      </section>
    </main>
  );
}
