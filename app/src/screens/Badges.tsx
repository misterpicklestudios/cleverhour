import { useEffect } from "preact/hooks";
import { BADGES } from "../core/badges";
import { store, touch } from "../core/store";
import { t } from "../i18n/en";
import { Icon } from "../ui/Icon";
import { Page } from "../ui/Page";

export function Badges() {
  const earned = BADGES.filter((b) => store.badges[b.id]).length;
  return (
    <Page title={t.badges.title} onTop aside={<span class="tally">{t.badges.count(earned, BADGES.length)}</span>}>
      <ul class="badges">
        {BADGES.map(({ id, icon, game }) => {
          const [name, how] = t.badges.list[id];
          return (
            <li key={id} class={`${game ? `game-${game}` : ""} ${store.badges[id] ? "earned" : ""}`}>
              <span class="medal"><Icon name={icon} size={30} /></span>
              <b>{name}</b>
              <span>{how}</span>
              <span class="sr">{store.badges[id] ? t.badges.earned : t.badges.locked}</span>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

/** Slides in after a new badge. Does not get in the way of playing. */
export function BadgeToast() {
  const { fresh } = store;
  const clear = () => {
    store.fresh = [];
    touch();
  };
  useEffect(() => {
    if (!fresh.length) return;
    const timer = setTimeout(clear, 4500);
    return () => clearTimeout(timer);
  }, [fresh.length]);
  if (!fresh.length) return null;
  const badge = BADGES.find((b) => b.id === fresh[fresh.length - 1])!;
  return (
    <button class={`toast ${badge.game ? `game-${badge.game}` : ""}`} aria-live="polite" onClick={clear}>
      <span class="medal"><Icon name={badge.icon} size={24} /></span>
      <span><small>{fresh.length > 1 ? t.badges.several(fresh.length) : t.badges.fresh}</small><b>{fresh.length > 1 ? fresh.slice(-3).map((id) => t.badges.list[id][0]).join(", ") : t.badges.list[badge.id][0]}</b></span>
    </button>
  );
}
