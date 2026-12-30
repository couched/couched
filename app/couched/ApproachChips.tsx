/** Choosing a point of view: the ones we know well, or any other by name. */
import { useState } from "react";

import { APPROACHES } from "./approaches";

const LAST = "couched:last-approach";
const lastUsed = () => {
  try {
    return localStorage.getItem(LAST);
  } catch {
    return null;
  }
};

const NONE: readonly string[] = [];

interface Props {
  /** Already given, so not offered again. */
  without?: readonly string[];
  disabled?: boolean;
  /** `asked` goes to the server; `name` is what to call it. */
  onPick: (asked: string, name: string) => void;
}

export function ApproachChips({ without = NONE, disabled = false, onPick }: Props) {
  const [other, setOther] = useState<string | null>(null);
  const [last] = useState(lastUsed);
  const offered = APPROACHES.filter(({ id }) => !without.includes(id));
  // The one they used last comes first.
  const ordered = [
    ...offered.filter(({ id }) => id === last),
    ...offered.filter(({ id }) => id !== last),
  ];

  if (other !== null) {
    const name = other.trim();
    return (
      <form
        className="other-approach"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.length > 1 && !disabled) onPick(name, name);
        }}
      >
        <input
          autoFocus
          aria-label="Name an approach"
          placeholder="e.g. Gestalt, EMDR, schema therapy"
          maxLength={60}
          value={other}
          onChange={(e) => setOther(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.nativeEvent.stopImmediatePropagation();
              setOther(null);
            }
          }}
        />
        <button className="small-btn main" type="submit" disabled={name.length < 2 || disabled}>
          Use it
        </button>
        <button className="small-btn" type="button" onClick={() => setOther(null)}>
          Back
        </button>
      </form>
    );
  }
  return (
    <div className="approach-chips">
      {ordered.map(({ id, name, tint }) => (
        <button
          key={id}
          className={tint}
          type="button"
          disabled={disabled}
          onClick={() => {
            try {
              localStorage.setItem(LAST, id);
            } catch {
              // Private browsing: the order just stays as it is.
            }
            onPick(id, name);
          }}
        >
          <i aria-hidden="true" />
          {name}
        </button>
      ))}
      <button className="l-other" type="button" disabled={disabled} onClick={() => setOther("")}>
        Another approach
      </button>
    </div>
  );
}
