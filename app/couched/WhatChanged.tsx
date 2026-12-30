/**
 * What exactly a change did to a patient, shown the way git shows a commit. It
 * comes from comparing the two profiles, not from an AI. As in the full profile,
 * what they may not have told you waits behind one more click.
 */
import { useEffect, useState } from "react";

import { markWords } from "../../server/domain/diff";
import { PART_NAMES, type PartName } from "../../server/domain/part-names";
import { api, type PatientChanges, problem } from "./api";
import { Dialog } from "./Dialog";
import { CHOICES, HIDDEN } from "./profile-fields";

type Change = PatientChanges["changes"][number];
type Difference = Change["differences"][number];

const NAMES: Record<string, string> = {
  ...PART_NAMES,
  age: "Age",
  pronouns: "Pronouns",
  occupation: "Job",
  cameAbout: "Came about",
  email: "First email",
  otherRisk: "More about risk",
};
const SECRET = new Set<string>([...HIDDEN, "otherRisk"]);

export function WhatChanged({
  patientId,
  first,
  changeId,
  onClose,
}: {
  patientId: string;
  first: string;
  /** Only this change. Null when it's about all of them: asked of the Coach, who can't tell which is meant. */
  changeId: string | null;
  onClose: () => void;
}) {
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    api.changes(patientId, changeId).then(
      (found) => here && setChanges(found.changes),
      (err: unknown) => here && setError(problem(err)),
    );
    return () => {
      here = false;
    };
  }, [patientId, changeId]);
  const [latest, ...earlier] = changes ?? [];

  return (
    <Dialog
      className="over-card full-profile what-changed"
      labelledBy="what-changed"
      onClose={onClose}
    >
      <div>
        <button className="look-close" type="button" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <h2 id="what-changed">What changed in {first}’s profile</h2>
        {error ? (
          <p role="alert">{error}</p>
        ) : !changes ? (
          <p>
            <span className="shim">Opening…</span>
          </p>
        ) : latest ? (
          <>
            <section>
              <Title change={latest} />
              <Diff change={latest} first={first} />
            </section>
            {earlier.length ? (
              <section>
                <h3>Earlier changes</h3>
                {earlier.map((change) => (
                  <details key={change.at} className="earlier-change">
                    <summary>
                      <Title change={change} />
                    </summary>
                    <Diff change={change} first={first} />
                  </details>
                ))}
              </section>
            ) : null}
          </>
        ) : (
          <p className="out-lead">No changes to show.</p>
        )}
      </div>
    </Dialog>
  );
}

/** What was asked for, when, and how much of the profile it touched. */
function Title({ change }: { change: Change }) {
  const when = new Date(change.at).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <span className="change-title">
      <b>{change.asked ? `“${change.asked}”` : "Edited in the full profile"}</b>
      <span>{when}</span>
      <Counts of={change.differences} />
    </span>
  );
}

function Counts({ of }: { of: Difference[] }) {
  const lines = of.flatMap((difference) => difference.lines);
  const [came, went] = (["new", "gone"] as const).map(
    (kind) => lines.filter(({ is }) => is === kind).length,
  );
  return (
    <span className="counts">
      {came ? (
        <span className="came">
          <span className="visually-hidden">Added: </span>
          <span aria-hidden="true">+</span>
          {came}
        </span>
      ) : null}
      {went ? (
        <span className="went">
          <span className="visually-hidden">Removed: </span>
          <span aria-hidden="true">−</span>
          {went}
        </span>
      ) : null}
    </span>
  );
}

function Diff({ change, first }: { change: Change; first: string }) {
  const open = change.differences.filter(({ part }) => !SECRET.has(part));
  const secret = change.differences.filter(({ part }) => SECRET.has(part));
  return (
    <div className="diff">
      {change.differences.length ? null : <p>This made no difference to the profile.</p>}
      {open.map((difference) => (
        <Part key={difference.part} difference={difference} />
      ))}
      {secret.length ? (
        <details>
          <summary>What {first} may not have told you</summary>
          {secret.map((difference) => (
            <Part key={difference.part} difference={difference} />
          ))}
        </details>
      ) : null}
    </div>
  );
}

const SIGN = { same: "", gone: "−", new: "+" };
const SAID = { same: "", gone: "Before: ", new: "Now: " };

function Part({ difference: { part, lines } }: { difference: Difference }) {
  const inWords = lines.map(({ is, text }) => ({
    is,
    text: CHOICES[part as PartName]?.[text] ?? text,
  }));
  return (
    <figure className="diff-part">
      <figcaption>
        <b>{NAMES[part] ?? part}</b>
        <Counts of={[{ part, lines }]} />
      </figcaption>
      {markWords(inWords).map(({ is, pieces }, n) => {
        const Line = is === "gone" ? "del" : is === "new" ? "ins" : "p";
        return (
          // The lines never move, so their place is who they are.
          // oxlint-disable-next-line react/no-array-index-key
          <Line key={n}>
            <span className="visually-hidden">{SAID[is]}</span>
            <i aria-hidden="true">{SIGN[is]}</i>
            <span>
              {pieces.map(({ text, changed }, at) =>
                // oxlint-disable-next-line react/no-array-index-key
                changed ? <mark key={at}>{text}</mark> : text,
              )}
            </span>
          </Line>
        );
      })}
    </figure>
  );
}
