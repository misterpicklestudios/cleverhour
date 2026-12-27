import { canVibrate } from "../core/device";
import { phoneIsCalm } from "../core/motion";
import { go, setSettings, store, type Route } from "../core/store";
import type { Settings as SettingsData } from "../core/db";
import { t } from "../i18n/en";
import { Icon, type IconName } from "../ui/Icon";
import { Choice, Page } from "../ui/Page";

declare const __VERSION__: string;
const s = t.settings;
const motions: SettingsData["motion"][] = ["system", "on", "off"];
const themes: SettingsData["theme"][] = ["system", "light", "dark"];

const Link = ({ to, icon, text, extra }: { to: Route; icon: IconName; text: string; extra?: string }) => (
  <button class="line-item" onClick={() => go(to)}><Icon name={icon} /><span>{text}</span>{extra && <small class="cut-off">{extra}</small>}<span class="flip"><Icon name="back" size={20} /></span></button>
);

export function Settings() {
  const { settings, ranking, badges } = store;
  const { theme, vibration, motion } = settings;
  return (
    <Page title={s.title}>
      <div class="lines">
        <Link to={{ name: "account" }} icon="person" text={t.account.title} extra={ranking.status === "on" ? ranking.name : undefined} />
        <Link to={{ name: "badges" }} icon="star" text={t.badges.title} extra={String(Object.keys(badges).length)} />
        <Link to={{ name: "groups" }} icon="people" text={t.groups.title} />
      </div>
      <h2>{s.theme}</h2>
      <Choice name="theme" label={s.theme} value={theme} options={themes.map((v) => [v, s.themes[v]])} onPick={(v) => setSettings({ theme: v })} />
      <h2>{s.motion}</h2>
      <Choice name="motion" label={s.motion} value={motion} options={motions.map((v) => [v, s.motions[v]])} onPick={(v) => setSettings({ motion: v })} />
      {motion === "system" && phoneIsCalm() && <p class="small">{s.calm}</p>}
      {canVibrate && <div class="lines"><label class="line-item">
        <span>{s.vibration}</span>
        <input type="checkbox" role="switch" checked={vibration} onChange={() => setSettings({ vibration: !vibration })} />
      </label></div>}
      <h2>{s.streakTitle}</h2>
      <p>{s.streakText}</p>
      <div class="lines"><Link to={{ name: "credits" }} icon="check" text={s.credits} /></div>
      <p class="small">{s.version(__VERSION__)}</p>
    </Page>
  );
}

export function Credits() {
  const c = t.credits;
  return (
    <Page title={c.title} onTop>
      <h2>{c.words}</h2><p>{c.wordsText}</p>
      <h2>{c.facts}</h2><p>{c.factsText}</p>
      <h2>{c.questions}</h2><p>{c.questionsText}</p>
      <h2>{c.font}</h2><p>{c.fontText}</p>
      <h2>{c.code}</h2><p>{c.codeText}</p>
    </Page>
  );
}
