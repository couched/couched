/** What you could say to the patient's last words: a line from each point of view, and why. */
import type { Suggestions } from "./api";
import { tintOf } from "./Evaluation";

export function SuggestedLines({
  lines,
  onUse,
}: {
  lines: Suggestions["suggestions"];
  /** Puts the words in the box, to change or send. Not once the talk has moved on. */
  onUse: ((words: string) => void) | undefined;
}) {
  return (
    <ul className="could-say">
      {lines.map(({ approach, name, say, why }) => (
        <li key={approach} className={tintOf(approach)}>
          <p className="could-head">
            <span>{name}</span>
            {onUse ? (
              <button
                className="link quiet"
                type="button"
                aria-label={`Use this: ${name}`}
                onClick={() => onUse(say)}
              >
                Use this
              </button>
            ) : null}
          </p>
          <p className="could-words">&ldquo;{say}&rdquo;</p>
          <p className="could-why">{why}</p>
        </li>
      ))}
    </ul>
  );
}
