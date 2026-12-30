/** The conversation with the Coach at home, and the box under it. */
import { type RefObject, useEffect, useRef, useState } from "react";

import { CoachMark } from "./CoachMark";
import { Composer } from "./Composer";
import { type Hint, hintsFor } from "./hints";
import { useStayAtEnd } from "./room-to-write";
import { type Item, ThreadItem } from "./Thread";

/** A question waiting for a yes or no: its buttons are above the box, and typing the answer does the same. */
export interface Question {
  /** Whose name can be in the answer. */
  about: string;
  yes: Choice;
  no: Choice;
}
interface Choice {
  label: string;
  run: () => unknown;
}

const PRIVATE_HINT =
  "Base them on the kind of client you see, not a real one: change names and details so no one could be identified.";

interface Props {
  items: Item[];
  busy: boolean;
  /** The Coach asked for a description, and the next message is one. */
  describing: boolean;
  /** First name of the patient just made or changed, while that is the last thing here. */
  made: string | null;
  question: Question | null;
  onChosen: () => void;
  /** Someone to suggest things about, and whether they've practised at all: what the suggestions follow. */
  about: { patient: string | null; practised: boolean };
  /** An earlier chat has just been opened: start at its last question, without travelling past the rest. */
  jump: RefObject<boolean>;
  box: RefObject<HTMLTextAreaElement | null>;
  onSend: (said: string) => void;
  onNew: () => void;
  onContact: () => void;
}

export function HomeChat({
  items,
  busy,
  describing,
  made,
  question,
  onChosen,
  about,
  jump,
  box,
  onSend,
  onNew,
  onContact,
}: Props) {
  const [text, setText] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  useStayAtEnd(scroller);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const asked = jump.current ? [...el.querySelectorAll<HTMLElement>(".msg-me")].at(-1) : null;
    if (asked)
      el.scrollTo({
        top: el.scrollTop + asked.getBoundingClientRect().top - el.getBoundingClientRect().top - 24,
      });
    else el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    jump.current = false;
  }, [items, jump]);

  const said = items.flatMap((item) => (item.kind === "me" ? [item.text] : []));
  const hints = hintsFor(
    describing
      ? { at: "describing" }
      : made
        ? { at: "made", patient: made }
        : { at: "home", ...about },
  ).filter((hint) => !("send" in hint && said.includes(hint.send)));
  // A filled-in suggestion can be swapped for another, but never replaces their own words.
  const canFill = !text.trim() || hints.some((hint) => "fill" in hint && hint.fill === text);
  function take(hint: Hint) {
    if (!("fill" in hint)) return onSend(hint.send);
    setText(hint.fill);
    box.current?.focus();
  }

  return (
    <section className="panel-chat" aria-label="Conversation with the Coach">
      <div className="ph">
        <div className="ph-who">
          <CoachMark />
          <span>
            <b>Coach</b>
            <small>AI practice coach. Not clinical supervision.</small>
          </span>
        </div>
        {said.length ? (
          <div className="ph-right">
            <button className="ghost" type="button" onClick={onNew}>
              New chat
            </button>
          </div>
        ) : null}
      </div>
      {/* Past the first message there are cards and answers that aren't kept anywhere. */}
      <div className="scroll" ref={scroller} data-only-here={items.length > 1 ? "" : undefined}>
        <div
          className="convo"
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label="Messages"
        >
          {items.map((item) => (
            <ThreadItem key={item.id} item={item} />
          ))}
        </div>
      </div>
      <div className="dock">
        <div className="sug" role="group" aria-label="Suggestions">
          {question
            ? [question.yes, question.no].map((choice) => (
                <button
                  key={choice.label}
                  className="chip"
                  type="button"
                  onClick={() => {
                    onChosen();
                    choice.run();
                  }}
                >
                  {choice.label}
                </button>
              ))
            : hints.map((hint) => (
                <button
                  key={hint.label}
                  className="chip clue"
                  type="button"
                  disabled={busy || ("fill" in hint && !canFill)}
                  onClick={() => take(hint)}
                >
                  {hint.label}
                </button>
              ))}
        </div>
        <Composer
          id="say"
          label="Message the Coach"
          placeholder={
            describing
              ? "e.g. a nurse in her thirties with panic attacks…"
              : "Describe a patient, or ask anything…"
          }
          text={text}
          busy={busy}
          box={box}
          onText={setText}
          onSend={(words) => {
            setText("");
            onSend(words);
          }}
        />
        <p className="under">
          {describing ? PRIVATE_HINT : "Invented patients; not therapy."}{" "}
          <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">
            Find a helpline
          </a>
          <button type="button" onClick={onContact}>
            Contact
          </button>
        </p>
      </div>
    </section>
  );
}
