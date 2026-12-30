/** A chat with the Coach, or a skill you practised: open it again, or delete it. */
import { useState } from "react";

import { problem } from "./api";
import { dayOf } from "./by-day";

interface Props {
  id: string;
  title: string;
  /** A second, quieter line. */
  about?: string;
  at: string;
  /** Asked before deleting it. */
  sure: string;
  /** It's the one on screen. */
  open: boolean;
  /** Something is being answered or made, which belongs to the chat on screen. */
  busy: boolean;
  onOpen: (id: string) => void;
  remove: (id: string) => Promise<unknown>;
  onDeleted: (id: string) => void;
}

export function KeptRow({
  id,
  title,
  about,
  at,
  sure,
  open,
  busy,
  onOpen,
  remove,
  onDeleted,
}: Props) {
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function drop() {
    setDeleting(true);
    setError(null);
    try {
      await remove(id);
      onDeleted(id);
    } catch (err) {
      setError(problem(err));
      setDeleting(false);
    }
  }

  return (
    <li className={`kept${open ? " now" : ""}`}>
      <button
        className="kept-name"
        type="button"
        title={title}
        aria-current={open || undefined}
        disabled={busy}
        onClick={() => onOpen(id)}
      >
        {title}
        {about ? <small>{about}</small> : null}
      </button>
      <time dateTime={at}>{dayOf(at)}</time>
      <button
        className="bin"
        type="button"
        aria-label={`Delete: ${title}`}
        title="Delete"
        disabled={busy || deleting}
        onClick={() => setConfirm(true)}
      >
        <svg aria-hidden="true">
          <use href="#i-trash" />
        </svg>
      </button>
      {confirm ? (
        <div className="row-acts" role="alert">
          <p>{sure}</p>
          <button
            className="small-btn danger"
            type="button"
            disabled={busy || deleting}
            onClick={() => void drop()}
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
          <button
            className="small-btn"
            type="button"
            disabled={deleting}
            onClick={() => setConfirm(false)}
          >
            Keep
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="row-error" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}
