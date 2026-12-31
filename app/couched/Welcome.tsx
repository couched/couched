/**
 * The homepage: one box that does the real thing. Until someone describes a
 * patient it types out a few itself, and the page takes on their colours. Creating
 * one needs an account, so the box turns into the chat and the Coach asks for
 * it there. Signing in opens a clean home: nothing written here is carried over.
 */
import { type FormEvent, useRef, useState } from "react";

import { AuthForm } from "./AuthForm";
import { CoachMark } from "./CoachMark";
import { Examples } from "./Examples";
import { Film } from "./Film";
import { GrowingText } from "./GrowingText";
import { hintsFor } from "./hints";
import { REPOSITORY } from "./repository";

const QUESTION = "Who would you like to practise with?";
/** What the box says until someone writes in it, and the colours the page takes on meanwhile. */
const SAYS = [
  QUESTION,
  ...hintsFor({ at: "describing" }).flatMap((hint) => ("fill" in hint ? [hint.fill] : [])),
];
const TINTS = ["ruth", "priya", "owen", "marcus"] as const;
export type Tint = (typeof TINTS)[number];

interface Props {
  text: string;
  onText: (text: string) => void;
  onTint: (tint: Tint) => void;
  auth: "up" | "in" | null;
  onAuth: (kind: "up" | "in") => void;
  onAuthed: (email: string) => void;
  onBack: () => void;
  onContact: () => void;
}

export function Welcome({
  text,
  onText,
  onTint,
  auth,
  onAuth,
  onAuthed,
  onBack,
  onContact,
}: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [wrote, setWrote] = useState(false);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (text.trim()) onAuth("up");
    else box.current?.focus();
  }

  if (auth) {
    return (
      <section className="panel-chat signing" aria-label="Conversation with the Coach">
        <div className="ph">
          <div className="ph-who">
            <CoachMark />
            <span>
              <b>Coach</b>
              <small>AI practice coach. Not clinical supervision.</small>
            </span>
          </div>
          <button className="ghost" type="button" onClick={onBack}>
            Back
          </button>
        </div>
        <div className="scroll">
          <div className="convo">
            <div className="m host" key={auth}>
              <CoachMark />
              <div className="body">
                <p>
                  {auth === "up"
                    ? "Let’s make you an account first. Your patients and sessions are saved to it."
                    : "Welcome back. Log in and your patients are here."}
                </p>
                <AuthForm kind={auth} onAuthed={onAuthed} onSwitch={onAuth} />
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="welcome" aria-labelledby="headline">
      <h1 id="headline">Practise therapy on AI&nbsp;patients</h1>
      <p className="sub">
        Describe a patient, or meet a random one, and hold a session with them. Then see how you did
        from any approach you choose, like CBT, IFS or psychodynamic. Or practise one skill at a
        time, like asking about suicide or holding back advice.
      </p>
      <form className="describe" onSubmit={submit}>
        <label className="visually-hidden" htmlFor="describe">
          Describe a patient
        </label>
        <div className="describe-box">
          <GrowingText
            id="describe"
            box={box}
            rows={3}
            maxLength={2000}
            value={text}
            placeholder={wrote ? QUESTION : " "}
            onChange={(event) => {
              setWrote(true);
              onText(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              submit();
            }}
          />
          <Examples
            texts={SAYS}
            playing={!wrote}
            onTurn={(turn) => onTint(TINTS[turn] ?? "ruth")}
          />
        </div>
        <div className="describe-acts">
          <button className="ghost" type="button" onClick={() => onAuth("up")}>
            Random patient
          </button>
          <button className="btn" type="submit">
            Create patient
          </button>
        </div>
      </form>
      <Film />
      <nav className="more-links" aria-label="More about Couched">
        <a className="link open-source" href={REPOSITORY} target="_blank" rel="noopener noreferrer">
          <svg aria-hidden="true">
            <use href="#i-github" />
          </svg>
          <span>
            Open source <span className="visually-hidden">on GitHub</span>
          </span>
        </a>
        <a className="link" href="/how-it-works">
          How it works
        </a>
        <a className="link" href="/skills">
          Skills
        </a>
        <a className="link" href="/privacy">
          Privacy
        </a>
        <button className="link" type="button" onClick={onContact}>
          Contact
        </button>
      </nav>
    </section>
  );
}
