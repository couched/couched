/** The message box: grows with the text, sends on Enter. */
import type { FormEvent, RefObject } from "react";

import { GrowingText } from "./GrowingText";

export const MAX_MESSAGE = 2000;

interface Props {
  id: string;
  label: string;
  placeholder: string;
  text: string;
  busy: boolean;
  box: RefObject<HTMLTextAreaElement | null>;
  onText: (text: string) => void;
  onSend: (text: string) => void;
}

export function Composer({ id, label, placeholder, text, busy, box, onText, onSend }: Props) {
  function submit(e?: FormEvent) {
    e?.preventDefault();
    const said = text.trim();
    if (said && !busy) onSend(said);
  }
  return (
    <form className="box" autoComplete="off" onSubmit={submit}>
      <label className="visually-hidden" htmlFor={id}>
        {label}
      </label>
      <GrowingText
        id={id}
        box={box}
        rows={1}
        value={text}
        maxLength={MAX_MESSAGE}
        placeholder={placeholder}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          submit();
        }}
      />
      <button className="send" type="submit" aria-label="Send" disabled={busy || !text.trim()}>
        <svg aria-hidden="true">
          <use href="#i-send" />
        </svg>
      </button>
    </form>
  );
}
