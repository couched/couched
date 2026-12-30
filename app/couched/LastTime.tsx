/** What was said last time, for anyone who'd read their notes before the client comes in. */
import { useState } from "react";

import { api, problem, type SessionView } from "./api";
import { Said } from "./Said";

export function LastTime({ sessionId, first }: { sessionId: string; first: string }) {
  const [last, setLast] = useState<SessionView | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setOpen((now) => !now);
    if (last) return;
    try {
      setError(null);
      setLast(await api.getSession(sessionId));
    } catch (err) {
      setError(problem(err));
    }
  }

  return (
    <div className="last-time">
      <button className="link" type="button" aria-expanded={open} onClick={() => void toggle()}>
        {open ? "Hide last session" : "Read last session"}
      </button>
      {open && error ? <p>{error}</p> : null}
      {open && last ? (
        <div>
          {last.turns.map((turn) =>
            turn.speaker === "note" ? null : (
              <p key={turn.idx}>
                <b>{turn.speaker === "patient" ? first : "You"}</b>{" "}
                {turn.speaker === "patient" ? <Said text={turn.text} /> : turn.text}
              </p>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
