/** The ways to begin, as the Coach offers them. */
import { type ReactNode, useContext } from "react";

import { Busy } from "./busy";

export function Roster({ children }: { children: ReactNode }) {
  return <div className="roster">{children}</div>;
}

function Row({
  sign,
  name,
  about,
  onClick,
}: {
  sign: ReactNode;
  name: string;
  about: string;
  onClick: () => void;
}) {
  return (
    <button className="pat" type="button" disabled={useContext(Busy)} onClick={onClick}>
      <span className="plus" aria-hidden="true">
        {sign}
      </span>
      <div className="who">
        <b>{name}</b>
        <span>{about}</span>
      </div>
    </button>
  );
}

export function CustomRow({ onClick }: { onClick: () => void }) {
  return (
    <Row
      sign="+"
      name="Create a custom patient"
      about="Describe anyone. I’ll play them."
      onClick={onClick}
    />
  );
}

export function RandomRow({ onClick }: { onClick: () => void }) {
  return (
    <Row
      sign={
        <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
          <rect
            x="2.5"
            y="2.5"
            width="11"
            height="11"
            rx="3"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
          />
          <circle cx="5.8" cy="5.8" r="1.1" fill="currentColor" />
          <circle cx="10.2" cy="10.2" r="1.1" fill="currentColor" />
          <circle cx="8" cy="8" r="1.1" fill="currentColor" />
        </svg>
      }
      name="Random patient"
      about="Someone new, made up for you."
      onClick={onClick}
    />
  );
}

export function PractiseRow({ onClick }: { onClick: () => void }) {
  return (
    <Row
      sign={
        <svg viewBox="0 0 16 16" width="17" height="17">
          <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.5" fill="none" />
          <circle cx="8" cy="8" r="1.9" fill="currentColor" />
        </svg>
      }
      name="Practise one skill"
      about="Short scenes, with anyone you like."
      onClick={onClick}
    />
  );
}
