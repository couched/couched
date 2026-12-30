import { type ReactNode, useContext } from "react";

import { Busy } from "./busy";
import { firstName, initialOf } from "./names";

/** The short email a patient sent: all you have before the first session. */
export function Mail({
  name,
  meta,
  email,
  changed,
  children,
}: {
  name: string;
  meta?: string;
  email: string;
  changed?: string[];
  children?: ReactNode;
}) {
  return (
    <article className="mailcard" aria-label={`Email from ${name}`}>
      <p className="mail-label">Email from {firstName(name)}, before your first session</p>
      <header>
        <span className="avatar" aria-hidden="true">
          {initialOf(name)}
        </span>
        <div>
          <b>{name}</b>
          {meta ? (
            <span
              className={
                changed?.some((field) => field === "age" || field === "occupation")
                  ? "changed"
                  : undefined
              }
            >
              {meta}
            </span>
          ) : null}
        </div>
      </header>
      <p className={changed?.includes("email") ? "changed" : undefined}>{email}</p>
      {children ? <div className="mail-acts">{children}</div> : null}
    </article>
  );
}

export function StartButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="btn" type="button" disabled={useContext(Busy)} onClick={onClick}>
      Start session
    </button>
  );
}
