/** The pieces of a judgement that both a session's replies and practice scenes show. */
import type { SyntheticEvent } from "react";

import { basisOf } from "../../server/domain/basis";
import type { Band, Evaluation } from "./api";
import { APPROACHES } from "./approaches";

export const BAND_LABEL: Record<Band, string> = {
  helpful: "Helpful",
  mixed: "Mixed",
  missed: "Missed it",
};
/** "7.5", or the word an older evaluation has instead of a score. */
export const scoreOf = ({ rating, band }: Evaluation["views"][number]) =>
  rating === undefined ? BAND_LABEL[band] : rating.toFixed(1);

export const tintOf = (approach: string) =>
  APPROACHES.find(({ id }) => id === approach)?.tint ??
  (approach === "safety" ? "l-safe" : "l-other");

export function IssueLine({ issue }: { issue: Evaluation["issue"] }) {
  if (!issue) return null;
  return (
    <p className="seen-issue">
      <b>
        {issue.kind === "unhelpful"
          ? "Practice issue"
          : `Practice issue: ${issue.label.toLowerCase()}`}
        .
      </b>{" "}
      {issue.note}
    </p>
  );
}

/** What has just been unfolded may be below the edge. */
function showAll({ currentTarget }: SyntheticEvent<HTMLDetailsElement>) {
  if (currentTarget.open) currentTarget.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/** What each point of view was written from. The scores and the words are the AI's, and it says so. */
export function Basis({ views }: { views: Evaluation["views"] }) {
  const known = views.flatMap(({ approach, name }) => {
    const basis = basisOf(approach);
    return basis ? [{ approach, name, ...basis }] : [];
  });
  if (!known.length) return null;
  return (
    <details className="from" onToggle={showAll}>
      <summary>Where this comes from</summary>
      <div className="sources">
        <p>The scores and the words are the AI&rsquo;s. What it looks for is based on:</p>
        <ul>
          {known.map(({ approach, name, from, read }) => (
            <li key={approach}>
              <b>{name}:</b> {from}.
              {read ? (
                <>
                  {" "}
                  <a href={read.url} target="_blank" rel="noopener noreferrer">
                    {read.title}
                  </a>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/** What a supervisor would have said there instead. */
export function Alternative({ words }: { words: string }) {
  return (
    <p className="alternative">
      <b>Alternative response:</b> &ldquo;{words}&rdquo;
    </p>
  );
}

/** What you could have said, once you ask to see it. */
export function Examples({ lines }: { lines: string[] }) {
  return (
    <details className="examples" onToggle={showAll}>
      <summary>What you could have said</summary>
      <ul>
        {lines.map((line) => (
          <li key={line}>&ldquo;{line}&rdquo;</li>
        ))}
      </ul>
    </details>
  );
}
