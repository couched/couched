/** Leaving for good. They type their email, so it can't happen by a slip. */
import { type FormEvent, useState } from "react";

import { api, logOut, problem } from "./api";
import { Dialog } from "./Dialog";

export function DeleteAccount({ email, onClose }: { email: string; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const same = typed.trim().toLowerCase() === email.toLowerCase();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!same || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteAccount(typed.trim());
      await logOut().catch(() => undefined);
      window.location.assign("/");
    } catch (err) {
      setError(problem(err));
      setDeleting(false);
    }
  }

  return (
    <Dialog className="over-card" labelledBy="delete-account" onClose={onClose} keep={deleting}>
      <div>
        <button className="look-close" type="button" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <h2 id="delete-account">Delete your account?</h2>
        <p>
          Your patients, sessions, feedback, practice and chats go with it. This can’t be undone.
        </p>
        <form onSubmit={(event) => void submit(event)}>
          <label className="visually-hidden" htmlFor="delete-email">
            Your email
          </label>
          <input
            id="delete-email"
            type="email"
            autoComplete="off"
            placeholder={email}
            value={typed}
            disabled={deleting}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button className="btn" type="submit" disabled={!same || deleting}>
            {deleting ? "Deleting…" : "Delete it all"}
          </button>
          {error ? (
            <p className="field-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="fine">Type your email to be sure.</p>
          )}
        </form>
      </div>
    </Dialog>
  );
}
