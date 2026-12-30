/** Undoing the end of a session. An earlier one can't be, until the sessions after it are gone: this says so, and leads there. */
import { useState } from "react";

import { api, type PatientFile, problem } from "./api";

interface Props {
  session: { patientId: string; number: number };
  first: string;
  latest: boolean;
  busy: boolean;
  onReopen: () => void;
  /** To their latest session, which is the first to delete. */
  onOther: (sessionId: string, latest: boolean) => void;
}

const list = new Intl.ListFormat("en-GB");

function deleteFirst(first: string, number: number, later: { number: number }[]): string {
  const numbers = list.format(later.map((session) => String(session.number)));
  return later.length > 1
    ? `${first} remembers session ${number} in the later ones. To reopen it, delete sessions ${numbers} first, in that order: open each one and press ⋯, then “Delete this session”.`
    : `${first} remembers session ${number} in session ${numbers}. To reopen it, delete session ${numbers} first: open it and press ⋯, then “Delete this session”.`;
}

export function ReopenSession({ session, first, latest, busy, onReopen, onOther }: Props) {
  const [asked, setAsked] = useState(false);
  const [later, setLater] = useState<PatientFile["sessions"]>([]);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setError(null);
    try {
      if (!latest) {
        const { sessions } = await api.patientFile(session.patientId);
        setLater(sessions.filter(({ number }) => number > session.number).toReversed());
      }
      setAsked(true);
    } catch (err) {
      setError(problem(err));
    }
  }

  if (!asked)
    return (
      <>
        <button className="ghost" type="button" disabled={busy} onClick={() => void ask()}>
          Reopen session
        </button>
        {error ? (
          <p className="row-error" role="alert">
            {error}
          </p>
        ) : null}
      </>
    );

  const last = later[0];
  return (
    <div className="reopen" role="alert">
      <p>
        {last
          ? deleteFirst(first, session.number, later)
          : `Only the goodbye goes, with any feedback on the whole session. ${first} won’t remember it.`}
      </p>
      <div>
        {last ? (
          <button className="small-btn main" type="button" onClick={() => onOther(last.id, true)}>
            Go to session {last.number}
          </button>
        ) : (
          <button
            className="small-btn main"
            type="button"
            autoFocus
            disabled={busy}
            onClick={() => {
              setAsked(false);
              onReopen();
            }}
          >
            Reopen
          </button>
        )}
        <button className="small-btn" type="button" onClick={() => setAsked(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
