/** The full profile as boxes to write in. Only what is different is sent, so an answer that came meanwhile isn't undone. */
import { type FormEvent, type ReactNode, useState } from "react";

import { PART_NAMES, type PartName } from "../../server/domain/part-names";
import { type FullProfile, problem, type ProfileEdits } from "./api";
import { GrowingText } from "./GrowingText";
import { CHOICES, EXAMPLES, HIDDEN, OPEN, TOO_SEVERE } from "./profile-fields";

type Parts = FullProfile["parts"];

export function ProfileForm({
  profile: { parts },
  first,
  onSave,
  onCancel,
}: {
  profile: FullProfile;
  first: string;
  onSave: (edits: ProfileEdits) => Promise<void>;
  onCancel: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(editsIn(new FormData(event.currentTarget), parts));
    } catch (err) {
      setError(problem(err));
      setSaving(false);
    }
  }

  const fields = (names: readonly PartName[]) =>
    names.map((name) => <Field key={name} name={name} value={parts[name]} />);

  return (
    <form className="profile-form" onSubmit={(event) => void save(event)}>
      {OPEN.map(({ title, parts: names }) => (
        <section key={title}>
          <h3>{title}</h3>
          {fields(names)}
        </section>
      ))}
      <details>
        <summary>What {first} may not have told you</summary>
        {fields(HIDDEN)}
      </details>
      <div className="profile-save">
        {error ? <p role="alert">{error}</p> : null}
        <button className="ghost" type="button" disabled={saving} onClick={onCancel}>
          Cancel
        </button>
        <button className="btn" type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function Field({ name, value }: { name: PartName; value: Parts[PartName] }): ReactNode {
  const choices = CHOICES[name];
  const several = Array.isArray(value);
  return (
    <label className="profile-part">
      <span className="part-name">
        {PART_NAMES[name]}
        {several ? <small>One on each line</small> : null}
      </span>
      {choices ? (
        <select name={name} defaultValue={String(value)}>
          {Object.entries(choices)
            .filter(([id]) => name !== "suicide" || !TOO_SEVERE.includes(id) || id === value)
            .map(([id, words]) => (
              <option key={id} value={id}>
                {words}
              </option>
            ))}
        </select>
      ) : name === "name" ? (
        <input name={name} defaultValue={String(value)} maxLength={100} pattern=".*\S.*" required />
      ) : (
        <GrowingText
          name={name}
          defaultValue={several ? value.join("\n") : value}
          placeholder={EXAMPLES[name]}
          maxLength={4000}
          rows={1}
        />
      )}
    </label>
  );
}

/** What was written, without the parts that are as they were. */
function editsIn(form: FormData, parts: Parts): ProfileEdits {
  const written = (Object.keys(parts) as PartName[]).map((name) => {
    const value = form.get(name);
    const text = typeof value === "string" ? value.replaceAll("\r\n", "\n").trim() : "";
    return [name, Array.isArray(parts[name]) ? linesOf(text) : text] as const;
  });
  return Object.fromEntries(
    written.filter(([name, now]) => JSON.stringify(now) !== JSON.stringify(tidy(parts[name]))),
  );
}

const linesOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** As the form gives it back when nobody touched it. */
const tidy = (value: string | string[]) =>
  Array.isArray(value) ? linesOf(value.join("\n")) : value.trim();
