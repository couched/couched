/** The conversation with the Coach at home: its messages and yours. */
import type { ReactNode } from "react";

import { CoachMark } from "./CoachMark";

export type Item =
  | { id: number; kind: "coach"; work?: string; body?: ReactNode; tag?: string }
  | { id: number; kind: "me"; text: string };

/** An item before it has an id. Distributes over the union, unlike Omit. */
export type NewItem = Item extends infer T ? (T extends Item ? Omit<T, "id"> : never) : never;

export function ThreadItem({ item }: { item: Item }) {
  switch (item.kind) {
    case "coach":
      return (
        <CoachMessage work={item.work} isNew={item.tag === "new"}>
          {item.body}
        </CoachMessage>
      );
    case "me":
      return (
        <p className="msg-me enter">
          <span className="visually-hidden">You: </span>
          {item.text}
        </p>
      );
  }
}

function CoachMessage({
  work,
  isNew,
  children,
}: {
  work?: string | undefined;
  isNew: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`m host enter${isNew ? " new" : ""}`}>
      <CoachMark />
      <div className="body">
        <span className="visually-hidden">Coach: </span>
        {work ? (
          isNew ? (
            <Making work={work} />
          ) : (
            <span className="did">
              <span className="shim">{work}</span>
            </span>
          )
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/** Someone being written: a light that becomes their avatar when they're ready. */
function Making({ work }: { work: string }) {
  return (
    <div className="mailcard making">
      <span className="orb" aria-hidden="true">
        <i />
      </span>
      <p>{work}</p>
      <small>About half a minute</small>
    </div>
  );
}
