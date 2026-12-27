import type { ComponentChildren } from "preact";
import { back } from "../core/store";
import { t } from "../i18n/en";
import { Icon } from "./Icon";

interface Props {
  title: ComponentChildren;
  /** Extra class for the content. */
  kind?: string;
  /** Pages below a tab have a way back. */
  onTop?: boolean;
  aside?: ComponentChildren;
  /** Stays in the colored part, under the title. */
  head?: ComponentChildren;
  children: ComponentChildren;
}

/** Every screen around the games: a colored head, and a sheet that scrolls. */
export const Page = ({ title, kind = "", onTop, aside, head, children }: Props) => (
  <main class={`page ${kind}`}>
    <header class="head">
      <div class="title">
        {onTop && <button class="round" aria-label={t.back} onClick={back}><Icon name="back" /></button>}
        <h1>{title}</h1>
        {aside}
      </div>
      {head}
    </header>
    <div class="paper">{children}</div>
  </main>
);

/** A round letter with a color of its own, the same everywhere. */
export const Face = ({ id, name, big }: { id: number; name: string; big?: boolean }) => (
  <span class={`face-letter c${id % 4} ${big ? "large" : ""}`} aria-hidden="true">{[...name][0].toUpperCase()}</span>
);

/** A few options side by side, with a marker that slides to the chosen one. */
export function Choice<T extends string>({ name, label, options, value, onPick }: { name: string; label: string; options: [T, string][]; value: T; onPick: (value: T) => void }) {
  const at = options.findIndex(([key]) => key === value);
  return (
    <div class="choice" role="radiogroup" aria-label={label} style={{ "--n": options.length, "--at": at }}>
      <i aria-hidden="true" />
      {options.map(([key, text]) => (
        <label key={key}><input type="radio" name={name} checked={key === value} onChange={() => onPick(key)} /><span>{text}</span></label>
      ))}
    </div>
  );
}
