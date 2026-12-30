/**
 * All of who the patient is, for anyone who'd rather know: a teacher setting up
 * an exercise, or a therapist looking back. What they haven't said yet waits
 * behind one more click, so reading about their life doesn't give it away.
 * Edit turns the same parts into boxes to write in (ProfileForm.tsx).
 */
import { type ReactNode, useEffect, useRef, useState } from "react";

import { PART_NAMES } from "../../server/domain/part-names";
import { api, type FullProfile as Profile, problem, type ProfileEdits } from "./api";
import { Dialog } from "./Dialog";
import { CHOICES, HIDDEN, OPEN } from "./profile-fields";
import { ProfileForm } from "./ProfileForm";

export function FullProfile({
  patientId,
  first,
  talking,
  onEdit,
  onClose,
}: {
  patientId: string;
  first: string;
  /** In a session with them now. */
  talking: boolean;
  onEdit: (edits: ProfileEdits) => Promise<Profile>;
  onClose: () => void;
}) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const name = useRef<HTMLHeadingElement>(null);
  /** Back to reading, from the top. */
  const read = () => {
    setEditing(false);
    name.current?.closest("dialog")?.scrollTo(0, 0);
  };
  useEffect(() => {
    let here = true;
    api.profile(patientId).then(
      (found) => here && setProfile(found),
      (err: unknown) => here && setError(problem(err)),
    );
    return () => {
      here = false;
    };
  }, [patientId]);

  /** Read before editing, and while at it. */
  const advice = (
    <p className="profile-advice">
      You can change how {first} is, like more guarded or easily hurt, at any time. Facts are best
      changed before they come up. Say {first} told you “I’ve been married ten years” and you change
      that to single: they’ll remember both, and may sound confused. If that happens, press{" "}
      <b>Take back</b> under the reply of yours that led to it. Your change stays.
    </p>
  );

  return (
    <Dialog
      className="over-card full-profile"
      labelledBy="full-profile"
      keep={editing}
      onClose={onClose}
    >
      <div>
        <button className="look-close" type="button" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <h2 id="full-profile" ref={name}>
          {profile?.name ?? first}
        </h2>
        {error ? (
          <p role="alert">{error}</p>
        ) : profile ? (
          <>
            <p className="out-lead">
              {profile.about}.{profile.cameAbout ? ` Came about ${profile.cameAbout}.` : null}
            </p>
            {editing ? (
              <>
                {advice}
                <ProfileForm
                  profile={profile}
                  first={first}
                  onCancel={read}
                  onSave={async (edits) => {
                    if (Object.keys(edits).length) {
                      setProfile(await onEdit(edits));
                      setSaved(true);
                    }
                    read();
                  }}
                />
              </>
            ) : (
              <>
                <div className="profile-acts">
                  <button
                    className="small-btn"
                    type="button"
                    onClick={() => {
                      setSaved(false);
                      setEditing(true);
                    }}
                  >
                    Edit
                  </button>
                  <span role="status">
                    {saved ? "Saved. " : null}
                    {talking
                      ? `Changes count from ${first}’s next reply. What’s already been said stays.`
                      : "Changes count from your next session."}
                  </span>
                </div>
                {advice}
                <Everything profile={profile} first={first} />
              </>
            )}
          </>
        ) : (
          <p>
            <span className="shim">Opening…</span>
          </p>
        )}
      </div>
    </Dialog>
  );
}

function Everything({ profile, first }: { profile: Profile; first: string }) {
  const { parts } = profile;
  const shown = (names: readonly (keyof typeof PART_NAMES)[]) =>
    names.map((name) => (
      <Part key={name} name={PART_NAMES[name]}>
        {asLines(parts, name)}
      </Part>
    ));
  return (
    <>
      {profile.toldYou.length ? (
        <dl>
          <Part name="Has told you">{profile.toldYou}</Part>
        </dl>
      ) : null}
      {OPEN.map(({ title, parts: names }) => (
        <section key={title}>
          <h3>{title}</h3>
          <dl>{shown(names)}</dl>
        </section>
      ))}
      <details>
        <summary>What {first} may not have told you</summary>
        <dl>
          {profile.lived.map(({ number, happened }) => (
            <Part key={number} name={`Before session ${number}`}>
              {[happened]}
            </Part>
          ))}
          {shown(HIDDEN)}
          <Part name="More about risk">{profile.otherRisk}</Part>
        </dl>
      </details>
    </>
  );
}

function asLines(parts: Profile["parts"], name: keyof typeof PART_NAMES): string[] {
  const value = parts[name];
  const choices = CHOICES[name];
  if (choices) return [choices[String(value)] ?? ""];
  return Array.isArray(value) ? value : [value];
}

/** One thing about them; nothing at all when there is nothing to say. */
function Part({ name, children }: { name: string; children: string[] }): ReactNode {
  const lines = children.filter((line) => line.trim());
  if (!lines.length) return null;
  return (
    <div>
      <dt>{name}</dt>
      {lines.map((line) => (
        <dd key={line}>{line}</dd>
      ))}
    </div>
  );
}
