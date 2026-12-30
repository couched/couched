/** Behind your initial: today's AI, your own key, writing to us, and leaving. */
import { useEffect, useRef, useState } from "react";

import { api, logOut, type Use } from "./api";
import { initialOf } from "./names";
import { UseInMenu } from "./OutOfAi";
import { useDismiss } from "./use-dismiss";

interface Props {
  email: string;
  use: Use | null;
  onUse: (use: Use) => void;
  onKey: () => void;
  onContact: () => void;
  onDelete: () => void;
}

export function AccountMenu({ email, use, onUse, onKey, onContact, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), root);
  useEffect(() => {
    void api.use().then(onUse, () => undefined);
  }, [open, onUse]);

  const choose = (what: () => void) => () => {
    setOpen(false);
    what();
  };
  async function signOut() {
    await logOut().catch(() => undefined);
    window.location.assign("/");
  }

  return (
    <div className="acct" ref={root}>
      <button
        className="me"
        type="button"
        aria-label={`Account: ${email}`}
        aria-expanded={open}
        onClick={() => setOpen((now) => !now)}
      >
        {initialOf(email)}
      </button>
      <div className="menu" hidden={!open}>
        <p className="who-am-i" title={email}>
          {email}
        </p>
        {use ? <UseInMenu use={use} onKey={choose(onKey)} /> : null}
        {use?.admin ? (
          <a href="/admin">
            <svg aria-hidden="true">
              <use href="#i-chart" />
            </svg>
            Admin{use.unread ? <small>{use.unread} new</small> : null}
          </a>
        ) : null}
        <button type="button" onClick={choose(onContact)}>
          <svg aria-hidden="true">
            <use href="#i-letter" />
          </svg>
          Contact
        </button>
        <button type="button" onClick={choose(onDelete)}>
          <svg aria-hidden="true">
            <use href="#i-trash" />
          </svg>
          Delete account
        </button>
        <button type="button" onClick={choose(() => void signOut())}>
          <svg aria-hidden="true">
            <use href="#i-out" />
          </svg>
          Log out
        </button>
      </div>
    </div>
  );
}
