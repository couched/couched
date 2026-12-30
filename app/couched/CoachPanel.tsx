/**
 * The Coach, beside a session or a practice scene. Before anything is asked it
 * shows what you can ask; after that the same suggestions wait above the box,
 * so the latest answer always has the room. The suggestions are fixed
 * (hints.ts) and follow where you are; anything can be typed.
 */
import { type RefObject, useEffect, useRef, useState } from "react";

import {
  api,
  type CoachAnswer,
  type CoachNote,
  problem,
  type Source,
  type Suggestions,
} from "./api";
import { ApproachChips } from "./ApproachChips";
import { CoachMark } from "./CoachMark";
import { CoachText, Sources } from "./CoachWords";
import { Composer } from "./Composer";
import type { CoachAsks } from "./hints";
import { Said } from "./Said";
import { SuggestedLines } from "./SuggestedLines";
import { useDismiss } from "./use-dismiss";
import { useLatest } from "./use-latest";
import { ONE_COLUMN, useNarrow } from "./use-narrow";
import { useSheet } from "./use-sheet";

interface Note {
  id: number;
  /** Null when the Coach spoke first. */
  question: string | null;
  about?: About | undefined;
  answer: string | null;
  sources: Source[];
  /** Things they could say, shown instead of the answer in words. */
  suggested?: Suggestions | null | undefined;
  /** The change it made to the patient, to look at from here: on a phone the panel covers the room. */
  changeId?: string | null;
  failed?: boolean;
  /** Not kept with the session: gone when the page is loaded again. */
  onlyHere?: boolean;
  /** What is being done, while there's no answer yet. */
  work?: string;
  /** What the button did, to do it again if it failed. */
  job?: Job;
}

/** The reply a question is about, and the moment it belongs to. */
type About = NonNullable<Parameters<typeof api.askCoach>[0]["about"]>;

/** What a button does; what it gives back is the answer. */
type Job = () => Promise<Suggestions | { answer: string; changeId: string | null }>;

export interface CoachChat {
  notes: Note[];
  asking: boolean;
  ask: (question: string, about?: About) => Promise<void>;
  retry: (note: Note) => void;
  /** Something said without a question to the Coach: a pause in the session, or a question for you. */
  say: (note: { question: string | null; answer: string }) => void;
  /** Something asked for with a button, done without asking the Coach first. */
  carry: (question: string, work: string, job: Job) => Promise<void>;
  reset: (notes: CoachNote[]) => void;
}

const opened = (notes: CoachNote[]): Note[] => notes.map((note, n) => ({ id: -1 - n, ...note }));

/** So the Coach knows what was suggested when they ask about it. */
const inWords = ({ suggestions }: Suggestions) =>
  suggestions.map(({ name, say, why }) => `${name}: “${say}” ${why}`).join("\n");

/**
 * One conversation with the Coach about one thing. `onAction` gets whatever it
 * was asked to do, and gives back which change it made to the patient, if it did.
 */
export function useCoachChat(
  place: { sessionId: string | null; sceneId: string | null },
  before: CoachNote[],
  onAction: (answer: CoachAnswer) => Promise<string | null> | null,
): CoachChat {
  const [notes, setNotes] = useState<Note[]>(() => opened(before));
  const [asking, setAsking] = useState(false);
  const nextId = useRef(1);
  /** Asked in a session that has been left since: the answer is kept, but nothing happens here because of it. */
  const latest = useLatest();
  const still = useRef<() => boolean>(() => true);
  useEffect(() => {
    still.current = latest();
  }, [latest]);

  async function ask(question: string, about?: About) {
    if (asking) return;
    const id = nextId.current++;
    const isHere = still.current;
    const history = notes
      .flatMap((note) =>
        !note.answer || note.failed
          ? []
          : [
              ...(note.question ? [{ role: "therapist" as const, text: note.question }] : []),
              { role: "coach" as const, text: note.answer },
            ],
      )
      .slice(-16);
    setAsking(true);
    setNotes((list) => [...list, { id, question, about, answer: null, sources: [] }]);
    const settle = (answer: string, sources: Source[] = [], more: Partial<Note> = {}) =>
      setNotes((list) =>
        list.map((note) =>
          note.id === id ? { ...note, answer, sources, failed: false, ...more } : note,
        ),
      );
    try {
      const answer = await api.askCoach({
        message: question,
        history,
        ...place,
        about: about ?? null,
        awaitingDescription: false,
      });
      if (!isHere()) return;
      if (answer.action === "change_patient") {
        // It takes a while and can fail, so nothing says it's done before it is.
        setNotes((list) =>
          list.map((note) => (note.id === id ? { ...note, work: "Making the change…" } : note)),
        );
        const changeId = await onAction(answer);
        return settle(answer.reply.trim() || "Done.", answer.sources, { changeId });
      }
      settle(
        answer.reply.trim() ||
          (answer.action === "end_session"
            ? "Ending the session."
            : answer.action === "none"
              ? "Go with what you notice in the room."
              : "All right."),
        answer.sources,
      );
      if (answer.action !== "none") await onAction(answer);
    } catch (err) {
      if (isHere()) settle(problem(err), [], { failed: true });
    } finally {
      if (isHere()) setAsking(false);
    }
  }
  async function carry(question: string, work: string, job: Job) {
    if (asking) return;
    const id = nextId.current++;
    const isHere = still.current;
    setAsking(true);
    setNotes((list) => [...list, { id, question, answer: null, sources: [], work, job }]);
    const settle = (settled: Partial<Note>) =>
      setNotes((list) => list.map((note) => (note.id === id ? { ...note, ...settled } : note)));
    await job().then(
      (given) =>
        settle(
          "answer" in given
            ? { ...given, onlyHere: true }
            : { answer: inWords(given), suggested: given },
        ),
      (err: unknown) => settle({ answer: problem(err), failed: true }),
    );
    if (isHere()) setAsking(false);
  }
  return {
    notes,
    asking,
    ask,
    carry,
    retry: (note) => {
      setNotes((list) => list.filter((other) => other.id !== note.id));
      if (!note.question) return;
      void (note.job
        ? carry(note.question, note.work ?? "", note.job)
        : ask(note.question, note.about));
    },
    say: (note) =>
      setNotes((list) =>
        note.question === null && list.some((other) => other.answer === note.answer)
          ? list
          : [...list, { id: nextId.current++, sources: [], ...note, onlyHere: true }],
      ),
    reset: (next) => {
      still.current = latest();
      setAsking(false);
      setNotes(opened(next));
    },
  };
}

/** People say "I don't know" more than once: it has to be the same line, not only the same words. */
const isAbout = ({ to, turnIdx }: Suggestions, last: Props["lastLine"]): boolean =>
  to === last?.text && turnIdx === last.turnIdx;

interface Props {
  chat: CoachChat;
  asks: CoachAsks;
  /** The person's last words, to have in view where the panel covers them. */
  lastLine?: { name: string; text: string; turnIdx?: number } | null;
  /** Makes the patient different: "more guarded". */
  onChange?: (change: string) => void;
  /** Shows what one change did. */
  onWhatChanged?: (changeId: string) => void;
  /** Puts one of them in the box to the patient, to change or send. */
  onUse?: (words: string) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  box: RefObject<HTMLTextAreaElement | null>;
}

export function CoachPanel({
  chat,
  asks,
  lastLine,
  onChange,
  onWhatChanged,
  onUse,
  open,
  onOpen,
  box,
}: Props) {
  const { notes, asking } = chat;
  const [text, setText] = useState("");
  const [tray, setTray] = useState<"views" | "questions" | "change" | null>(null);
  /** Older answers opened again. */
  const [unfolded, setUnfolded] = useState<number[]>([]);
  const panel = useRef<HTMLElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const over = useNarrow(ONE_COLUMN) && open;
  useDismiss(over, () => onOpen(false), panel);
  useSheet(over, panel);

  const latest = notes.at(-1) ?? null;
  useEffect(() => {
    // The newest question goes to the top, so its answer is read from the beginning.
    const list = thread.current;
    const last = list?.querySelector<HTMLElement>("[data-latest]");
    if (list && last)
      list.scrollTo({
        top: last.offsetTop - list.offsetTop - 6,
        behavior: open ? "auto" : "smooth",
      });
  }, [latest?.id, latest?.answer, open]);

  function ask(question: string) {
    setTray(null);
    setText("");
    void chat.ask(question);
  }
  const views = asks.pointOfView ? (
    <section>
      <h3>{asks.pointOfView.lead}?</h3>
      <p>From the point of view of</p>
      <ApproachChips disabled={asking} onPick={(_, name) => ask(asks.pointOfView!.ask(name))} />
    </section>
  ) : null;
  const change =
    asks.change && onChange ? (
      <section>
        <h3>Make {asks.change.first}&hellip;</h3>
        <div className="changes">
          {asks.change.ways.map((how) => (
            <button
              key={how}
              className="chip"
              type="button"
              disabled={asking}
              onClick={() => {
                setTray(null);
                onChange(how);
              }}
            >
              {how}
            </button>
          ))}
          <button
            className="chip clue"
            type="button"
            disabled={asking}
            onClick={() => {
              setTray(null);
              setText(`Make ${asks.change?.first} `);
              box.current?.focus();
            }}
          >
            something else&hellip;
          </button>
        </div>
        <p className="change-any">
          You can change anything: just tell me, or edit it in <b>Full profile</b>.
        </p>
      </section>
    ) : null;
  const questions = (
    <section>
      {notes.length ? null : <h3>{asks.pointOfView || change ? "Or ask" : asks.title}</h3>}
      <ul className="ask-list">
        {asks.questions.map((question) => (
          <li key={question}>
            <button type="button" disabled={asking} onClick={() => ask(question)}>
              {question}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <aside
      ref={panel}
      className={`beside coach-panel${open ? " open" : ""}`}
      aria-label="Coach"
      {...(over ? { role: "dialog", "aria-modal": true } : {})}
    >
      <header>
        <h2>
          <CoachMark />
          Coach
        </h2>
        <p>Only you see this.</p>
        <button
          className="beside-close"
          type="button"
          aria-label="Close"
          onClick={() => onOpen(false)}
        >
          ×
        </button>
      </header>
      {lastLine ? (
        <div className="coach-last">
          <p>
            <b>{lastLine.name}</b> <Said text={lastLine.text} />
          </p>
        </div>
      ) : null}
      <div
        className="coach-notes"
        ref={thread}
        role="log"
        aria-live="polite"
        data-only-here={
          notes.some((note) => note.onlyHere || note.changeId || note.failed) ? "" : undefined
        }
      >
        {notes.length ? (
          notes.map((note) => {
            const isLatest = note === latest;
            if (!isLatest && !unfolded.includes(note.id) && note.question) {
              return (
                <button
                  key={note.id}
                  className="coach-old"
                  type="button"
                  aria-expanded="false"
                  onClick={() => setUnfolded((list) => [...list, note.id])}
                >
                  {note.question}
                </button>
              );
            }
            return (
              <div
                key={note.id}
                className="coach-note"
                {...(isLatest ? { "data-latest": "" } : {})}
              >
                {note.question ? (
                  isLatest ? (
                    <p className="msg-me">
                      <span className="visually-hidden">You: </span>
                      {note.question}
                    </p>
                  ) : (
                    <button
                      className="coach-old"
                      type="button"
                      aria-expanded="true"
                      onClick={() => setUnfolded((list) => list.filter((id) => id !== note.id))}
                    >
                      {note.question}
                    </button>
                  )
                ) : null}
                {note.answer === null ? (
                  <p className="coach-said">
                    <span className="shim">{note.work ?? "Thinking…"}</span>
                  </p>
                ) : (
                  <div className="coach-said">
                    {note.suggested ? (
                      <SuggestedLines
                        lines={note.suggested.suggestions}
                        onUse={isAbout(note.suggested, lastLine) ? onUse : undefined}
                      />
                    ) : (
                      <CoachText text={note.answer} />
                    )}
                    {note.changeId && onWhatChanged ? (
                      <button
                        className="small-btn"
                        type="button"
                        onClick={() => onWhatChanged(note.changeId!)}
                      >
                        What changed
                      </button>
                    ) : null}
                    {note.sources.length ? (
                      <details className="from">
                        <summary>Where this comes from</summary>
                        <Sources sources={note.sources} />
                      </details>
                    ) : null}
                    {note.failed ? (
                      <button
                        className="small-btn"
                        type="button"
                        disabled={asking}
                        onClick={() => chat.retry(note)}
                      >
                        Try again
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="asks">
            {views}
            {change}
            {questions}
          </div>
        )}
      </div>
      <div className="coach-dock">
        {notes.length ? (
          <>
            {tray ? (
              <div className="asks tray">
                {tray === "views" ? views : tray === "change" ? change : questions}
              </div>
            ) : null}
            <div className="tray-tabs">
              {asks.pointOfView ? (
                <button
                  className="small-btn"
                  type="button"
                  aria-expanded={tray === "views"}
                  onClick={() => setTray((now) => (now === "views" ? null : "views"))}
                >
                  <span className="dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  Points of view
                </button>
              ) : null}
              <button
                className="small-btn"
                type="button"
                aria-expanded={tray === "questions"}
                onClick={() => setTray((now) => (now === "questions" ? null : "questions"))}
              >
                Questions to ask
              </button>
              {change ? (
                <button
                  className="small-btn"
                  type="button"
                  aria-expanded={tray === "change"}
                  onClick={() => setTray((now) => (now === "change" ? null : "change"))}
                >
                  Change {asks.change?.first}
                </button>
              ) : null}
            </div>
          </>
        ) : null}
        <Composer
          id="ask-coach"
          label="Ask your coach"
          placeholder={change ? `Ask anything, or change ${asks.change?.first}` : "Ask anything"}
          text={text}
          busy={asking}
          box={box}
          onText={setText}
          onSend={ask}
        />
        <p className="under">AI practice coach. Not clinical supervision.</p>
      </div>
    </aside>
  );
}
