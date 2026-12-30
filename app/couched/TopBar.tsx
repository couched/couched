/** The top of every page: the name, the way home, and whatever belongs on the right. */
import type { ReactNode } from "react";

import { Logo } from "./Logo";
import { LookButton } from "./LookButton";

interface Props {
  /** Not known yet who is here, so what's on the right waits. */
  pending?: boolean;
  /** Signed in, the logo starts a new chat; otherwise it's a plain link home. */
  onLogo?: () => void;
  /** The way home, when somewhere else: from a room, or from a chat. */
  onLeave?: (() => void) | null;
  children?: ReactNode;
}

export function TopBar({ pending = false, onLogo, onLeave, children }: Props) {
  return (
    <header className="bar">
      <div className="bar-left">
        <a
          className="logo"
          href="/"
          onClick={(event) => {
            if (!onLogo || event.metaKey || event.ctrlKey) return;
            event.preventDefault();
            onLogo();
          }}
        >
          <Logo />
        </a>
        {onLeave ? (
          <button className="back-home" type="button" onClick={onLeave}>
            <svg aria-hidden="true">
              <use href="#i-home" />
            </svg>
            <span>Home</span>
          </button>
        ) : null}
      </div>
      <div className={`right${pending ? " pending" : ""}`}>
        <LookButton />
        {children}
      </div>
    </header>
  );
}
