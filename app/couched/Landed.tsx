/** After a session: guess how a reply landed with the patient, then see. */
import { useState } from "react";

import { api, type Landed as LandedData, type Moved, problem } from "./api";

const GUESS: Record<Moved, string> = {
  opened: "Opened up",
  same: "No change",
  "pulled-back": "Pulled back",
};
const WAS: Record<Moved, (first: string) => string> = {
  opened: (first) => `${first} opened up a little.`,
  same: (first) => `${first} stayed where they were.`,
  "pulled-back": (first) => `${first} pulled back.`,
};

export function Landed({
  sessionId,
  turnIdx,
  first,
}: {
  sessionId: string;
  turnIdx: number;
  first: string;
}) {
  const [guess, setGuess] = useState<Moved | null>(null);
  const [landed, setLanded] = useState<LandedData | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(moved: Moved) {
    setGuess(moved);
    setError(null);
    try {
      setLanded(await api.howItLanded(sessionId, turnIdx));
    } catch (err) {
      setError(problem(err));
    }
  }

  if (error) {
    return (
      <div className="own enter">
        <p className="reply-error" role="alert">
          {error}
        </p>
        {guess ? (
          <button className="small-btn" type="button" onClick={() => void choose(guess)}>
            Try again
          </button>
        ) : null}
      </div>
    );
  }
  if (!guess || !landed) {
    return (
      <div className="own enter" role="group" aria-label={`How did ${first} take it?`}>
        <p>How did {first} take it?</p>
        <div>
          {(Object.keys(GUESS) as Moved[]).map((moved) => (
            <button
              key={moved}
              className="small-btn"
              type="button"
              disabled={guess !== null}
              onClick={() => void choose(moved)}
            >
              {GUESS[moved]}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="landed enter">
      <p>
        <b>{WAS[landed.moved](first)}</b>{" "}
        {guess === landed.moved ? "As you thought." : `You thought: ${GUESS[guess].toLowerCase()}.`}
      </p>
      {landed.felt ? <blockquote>&ldquo;{landed.felt}&rdquo;</blockquote> : null}
    </div>
  );
}
