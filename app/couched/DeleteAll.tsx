/** Everything in one list at home, deleted at once. Asked first, and it says how many. */
import { useState } from "react";

import { problem } from "./api";

export interface Clearing {
  /** What they are called, more than one: "patients". */
  things: string;
  /** What goes with them, or stays. */
  also: string;
  busy: boolean;
  run: () => Promise<unknown>;
  /** They're gone. */
  onDone: () => void;
}

/** A list never holds more than this, so there may be others. */
const MOST_LISTED = 500;

export function DeleteAll({
  things,
  also,
  busy,
  run,
  onDone,
  count,
  onClose,
}: Clearing & { count: number; onClose: () => void }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function drop() {
    setDeleting(true);
    setError(null);
    try {
      await run();
    } catch (err) {
      setError(problem(err));
      setDeleting(false);
      return;
    }
    onClose();
    onDone();
  }

  return (
    <div className="shelf-sure" role="alert">
      <div className="row-acts">
        <p>
          Delete all {count < MOST_LISTED ? count : "your"} {things}? {also} This can&rsquo;t be
          undone.
        </p>
        <button
          className="small-btn danger"
          type="button"
          disabled={busy || deleting}
          onClick={() => void drop()}
        >
          {deleting ? "Deleting…" : "Delete all"}
        </button>
        <button className="small-btn" type="button" disabled={deleting} onClick={onClose}>
          Keep
        </button>
      </div>
      {error ? <p className="row-error">{error}</p> : null}
    </div>
  );
}
