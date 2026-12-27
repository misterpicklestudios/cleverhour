import { useEffect, useRef } from "preact/hooks";
import type { Standing } from "../../../shared/ranking";
import { hasGoogle, shouldOfferSaving } from "../core/account";
import { getPlay, go, notNow, store } from "../core/store";
import { dial } from "../games/registry";
import { t } from "../i18n/en";
import { ordinal } from "../core/words";
import { GoogleButton } from "./Account";

const p = t.savePrompt;

/** After a game, back on the dial or the ranking: offer to keep the progress online. Never during a game. */
export function SavePrompt() {
  const dialog = useRef<HTMLDialogElement>(null);
  const offer = shouldOfferSaving();
  useEffect(() => {
    if (!offer) return;
    // A moment to see the dial first.
    const timer = setTimeout(() => dialog.current?.showModal(), 700);
    return () => clearTimeout(timer);
  }, [offer]);
  if (!offer) return null;

  const best = dial
    .map((id) => getPlay(store.today, id)?.standing)
    .filter((s): s is Standing => !!s && s.players > 1)
    .sort((a, b) => a.rank / a.players - b.rank / b.players)[0];
  const google = hasGoogle();
  const account = () => {
    notNow();
    go({ name: "account" });
  };
  return (
    <dialog ref={dialog} class="sheet save" aria-labelledby="save-title" onClose={notNow}>
      <h2 id="save-title" tabIndex={-1} autofocus>{p.title}</h2>
      <p>{best && <><b>{p.playing(ordinal(best.rank), best.players)}</b><br /></>}{store.ranking.status === "on" ? p.known : p.text}</p>
      {google ? <GoogleButton text={t.account.google} /> : <button class="big" onClick={account}>{p.save}</button>}
      {google && <button class="quiet" onClick={account}>{p.other}</button>}
      <button class="quiet" onClick={() => dialog.current?.close()}>{p.later}</button>
    </dialog>
  );
}
