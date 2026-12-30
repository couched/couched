/** Behind ⋯ at the top of a session: their other sessions, and deleting this one or the patient. */
import { useRef, useState } from "react";

import { api, type PatientFile, problem, type SessionView } from "./api";
import { useDismiss } from "./use-dismiss";

type What = "session" | "patient";

interface Props {
  session: SessionView;
  first: string;
  /** Only their latest session can go on its own: the ones after it remember it. */
  latest: boolean;
  /** The patient is answering, or something is being changed. */
  busy: boolean;
  onOther: (sessionId: string, latest: boolean) => void;
  onDeleted: (what: What) => void;
}

export function SessionMenu({ session, first, latest, busy, onOther, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const [sessions, setSessions] = useState<PatientFile["sessions"]>([]);
  const [sure, setSure] = useState<What | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const close = () => {
    setOpen(false);
    setSure(null);
    setError(null);
  };
  useDismiss(open, close, root);

  function toggle() {
    if (open) return close();
    setOpen(true);
    api.patientFile(session.patientId).then(
      (file) => setSessions(file.sessions.toReversed()),
      (err: unknown) => setError(problem(err)),
    );
  }
  async function remove(what: What) {
    setDeleting(true);
    setError(null);
    try {
      await (what === "patient" ? api.remove(session.patientId) : api.deleteSession(session.id));
      onDeleted(what);
    } catch (err) {
      setError(problem(err));
      setDeleting(false);
    }
  }

  return (
    <div className="more" ref={root}>
      <button
        className="ghost"
        type="button"
        aria-label={`More about ${first}`}
        title="More"
        aria-expanded={open}
        onClick={toggle}
      >
        <svg aria-hidden="true">
          <use href="#i-more" />
        </svg>
      </button>
      <div className="menu" hidden={!open}>
        {sure ? (
          <div className="sure" role="alert">
            <p>
              {sure === "patient"
                ? `Delete ${first} and every session with them? This can’t be undone.`
                : `Delete session ${session.number}? ${first} won’t remember it. This can’t be undone.`}
            </p>
            <div>
              <button
                className="small-btn danger"
                type="button"
                disabled={deleting}
                onClick={() => void remove(sure)}
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
              <button
                className="small-btn"
                type="button"
                disabled={deleting}
                onClick={() => setSure(null)}
              >
                Keep
              </button>
            </div>
          </div>
        ) : (
          <>
            {sessions.length > 1 ? (
              <div className="menu-sessions">
                {sessions.map(({ id, number, status }, n) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={id === session.id || undefined}
                    onClick={() => {
                      close();
                      if (id !== session.id) onOther(id, n === 0);
                    }}
                  >
                    Session {number}
                    {id === session.id ? (
                      <small>This one</small>
                    ) : status === "open" ? (
                      <small>Open</small>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
            {latest ? (
              <button type="button" disabled={busy} onClick={() => setSure("session")}>
                <Bin />
                Delete this session
              </button>
            ) : null}
            <button type="button" disabled={busy} onClick={() => setSure("patient")}>
              <Bin />
              Delete {first} and all sessions
            </button>
          </>
        )}
        {error ? (
          <p className="row-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

const Bin = () => (
  <svg aria-hidden="true">
    <use href="#i-trash" />
  </svg>
);
