/**
 * Writing to whoever runs Couched: a letter you fill in. Only people bring
 * colour here, so it takes on the writer's once they give a name. Sent, the
 * sheet folds in three and their initial seals it.
 */
import { type FormEvent, useEffect, useRef, useState } from "react";

import { api, problem } from "./api";
import { Dialog } from "./Dialog";
import { firstName, initialOf } from "./names";
import { usePersonCheck } from "./person-check";
import { palette } from "./session-view";

interface Letter {
  name: string;
  text: string;
  email: string;
}
type Part = keyof Letter;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** What still has to be filled in, top to bottom. */
function missing({ name, text, email }: Letter): [Part, string] | null {
  if (!name.trim()) return ["name", "Who is it from? Add your name."];
  if (!text.trim()) return ["text", "The letter is still empty."];
  if (!EMAIL.test(email.trim())) return ["email", "That doesn’t look like an email address."];
  return null;
}

export function Contact({
  email,
  onClose,
}: {
  /** The account's, if they're logged in. */ email: string;
  onClose: () => void;
}) {
  const sheet = useRef<HTMLFormElement>(null);
  const [letter, setLetter] = useState<Letter>({ name: "", text: "", email });
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const person = usePersonCheck("contact");
  const [wrong, setWrong] = useState<[Part | null, string] | null>(null);
  /** Sent: how tall the sheet was, so it folds exactly where it lay. */
  const [folded, setFolded] = useState<number | null>(null);
  /** How far down a long message was, so it doesn't jump as it folds. */
  const scrolled = useRef(0);
  useEffect(() => {
    sheet.current?.querySelector<HTMLElement>('[name="name"]')?.focus();
  }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const gap = missing(letter);
    setWrong(gap);
    if (gap) return sheet.current?.querySelector<HTMLElement>(`[name="${gap[0]}"]`)?.focus();
    setSending(true);
    scrolled.current = sheet.current?.querySelector("textarea")?.scrollTop ?? 0;
    try {
      const token = await person.token();
      await api.contact(
        {
          name: letter.name.trim(),
          text: letter.text.trim(),
          email: letter.email.trim(),
          website,
        },
        token,
      );
      setFolded(sheet.current?.offsetHeight ?? 420);
    } catch (error) {
      setWrong([null, problem(error)]);
    }
    setSending(false);
  }
  function change(part: Part, value: string) {
    setLetter((now) => ({ ...now, [part]: value }));
    if (wrong) setWrong(null);
  }

  const name = letter.name.trim();
  const seal = (
    <span className="avatar" aria-hidden="true">
      {name ? initialOf(name) : ""}
    </span>
  );
  return (
    <Dialog
      className={`contact ${name ? palette(name.toLowerCase()) : "nobody"}`}
      label="Write to Couched"
      onClose={onClose}
      keep={folded === null && !!letter.text.trim()}
    >
      {folded === null ? (
        <form ref={sheet} className="letter-paper" noValidate onSubmit={(e) => void send(e)}>
          <button className="look-close" type="button" aria-label="Close" onClick={onClose}>
            ×
          </button>
          <Words letter={letter} wrong={wrong?.[0] ?? null} busy={sending} onChange={change} />
          {/* Out of sight and out of the tab order: whatever fills this in isn't a person. */}
          <label className="contact-trap" aria-hidden="true">
            Website
            <input
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
          {person.place}
          <footer>
            {seal}
            <p className={wrong ? "wrong" : ""} role={wrong ? "alert" : undefined}>
              {wrong?.[1] ??
                "This goes to whoever runs Couched. Please leave out anything about real clients."}
            </p>
            <button className="send-letter" type="submit" disabled={sending}>
              {sending ? (person.waitingFor ?? "Sending…") : "Send"}
            </button>
          </footer>
        </form>
      ) : (
        <div className="folding" style={{ height: folded }}>
          <div className="fold" aria-hidden="true" inert>
            {(["mid", "low", "top"] as const).map((third) => (
              <div key={third} className={`third ${third}`}>
                <div className="face">
                  <div className="letter-paper" style={{ height: folded }}>
                    <Words
                      letter={letter}
                      wrong={null}
                      busy
                      scrolled={scrolled.current}
                      onChange={() => undefined}
                    />
                  </div>
                </div>
                <div className="back" />
              </div>
            ))}
            {seal}
          </div>
          <div className="sent" role="status">
            <h2>Sent. Thank you, {firstName(name)}.</h2>
            <p>Any answer will go to {letter.email.trim()}.</p>
            <button className="ghost" type="button" autoFocus onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** The letter itself: the one being written, and the same words on the sheet as it folds. */
function Words({
  letter,
  wrong,
  busy,
  scrolled,
  onChange,
}: {
  letter: Letter;
  wrong: Part | null;
  busy: boolean;
  scrolled?: number;
  onChange: (part: Part, value: string) => void;
}) {
  const line = (part: "name" | "email", label: string, placeholder: string, max: number) => (
    <input
      name={part}
      type={part === "email" ? "email" : "text"}
      aria-label={label}
      aria-invalid={wrong === part}
      autoComplete={part}
      placeholder={placeholder}
      maxLength={max}
      size={Math.max(placeholder.length, letter[part].length)}
      value={letter[part]}
      readOnly={busy}
      onChange={(e) => onChange(part, e.target.value)}
    />
  );
  return (
    <>
      <p>Hi, I’m {line("name", "Your name", "your name", 80)}</p>
      <textarea
        ref={(el) => {
          if (el && scrolled) el.scrollTop = scrolled;
        }}
        name="text"
        aria-label="Your message"
        aria-invalid={wrong === "text"}
        placeholder="What’s on your mind?"
        rows={5}
        maxLength={4000}
        value={letter.text}
        readOnly={busy}
        onChange={(e) => onChange("text", e.target.value)}
      />
      <p>Write back to me at {line("email", "Your email", "you@example.com", 200)}</p>
    </>
  );
}
