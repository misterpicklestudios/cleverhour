import { useState } from "preact/hooks";
import { messageOf } from "../core/ranking";
import { t } from "../i18n/en";

interface Props { label: string; start?: string; button: string; max: number; onSave: (value: string) => Promise<unknown> }

/** One text field with a button, and the answer of the server when it says no. */
export function OneField({ label, start = "", button, max, onSave }: Props) {
  const [value, setValue] = useState(start);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      class="one-field"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !value.trim()) return;
        setBusy(true);
        setProblem("");
        try {
          await onSave(value);
          setValue(start);
        } catch (error) {
          setProblem(messageOf(error));
        }
        setBusy(false);
      }}
    >
      <label>
        {label}
        <input type="text" value={value} maxLength={max} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => setValue(e.currentTarget.value)} />
      </label>
      {problem && <p class="problem" role="alert">{problem}</p>}
      <button class="big" disabled={busy}>{busy ? t.account.wait : button}</button>
    </form>
  );
}
