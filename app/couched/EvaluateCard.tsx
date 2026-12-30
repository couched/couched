/**
 * Evaluating one reply in one card: several points of view at once, each with a
 * score, an assessment and what it would have said instead. From there: say it
 * again, ask the Coach, or add another point of view. It closes at any moment
 * and keeps its place. On a phone it opens as a sheet, with the reply on top.
 */
import {
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { api, type Evaluation, problem, type ReplyFeedback, type ReplyPlace } from "./api";
import { ApproachChips } from "./ApproachChips";
import { Alternative, BAND_LABEL, Basis, Examples, IssueLine, scoreOf, tintOf } from "./Evaluation";
import { GrowingText } from "./GrowingText";
import { useNarrow } from "./use-narrow";
import { useSheet } from "./use-sheet";

type View = Evaluation["views"][number];

/** A question about a rating, and the words it's about in full. */
export interface AboutReply {
  text: string;
  /** Said again in the card, so it isn't in the session. */
  tried: boolean;
  /** What the evaluation they're asking about said. */
  note: string | null;
}

const excerpt = (text: string) => (text.length > 70 ? `${text.slice(0, 67).trimEnd()}…` : text);
/** Everything the evaluation said, for the Coach. */
const inWords = ({ views }: Evaluation) =>
  views
    .map((view) => `${view.name}, ${scoreOf(view)}: ${view.note}`)
    .join("\n")
    .slice(0, 4000);

interface Props {
  open: boolean;
  onClose: () => void;
  at: ReplyPlace;
  turnIdx: number;
  text: string;
  first: string;
  feedback: ReplyFeedback | null;
  canTakeBack: boolean;
  busy: boolean;
  onFeedback: (change: (now: ReplyFeedback | null) => ReplyFeedback | null) => void;
  /** The session goes back to this moment and these words are sent instead. */
  onSayInstead: (words: string) => void;
  onAskCoach: (question: string, about: AboutReply) => void;
  /** Still answering something else, so it can't be asked yet. */
  coachBusy: boolean;
}

export function EvaluateCard({
  open,
  onClose,
  at,
  turnIdx,
  text,
  first,
  feedback,
  canTakeBack,
  busy,
  onFeedback,
  onSayInstead,
  onAskCoach,
  coachBusy,
}: Props) {
  const narrow = useNarrow();
  /** Being written now; the name of the point of view when it's one they added. */
  const [asking, setAsking] = useState<{ name: string | null } | null>(null);
  /** 0 is the reply itself, then each time it was said again. */
  const [attempt, setAttempt] = useState(feedback?.attempts.length ?? 0);
  const [adding, setAdding] = useState(false);
  /** What they wanted to do with the reply, asked only before they've seen anything about it. */
  const [aim, setAim] = useState("");
  const [again, setAgain] = useState<{ words: string; checking: boolean } | null>(null);
  const [replacing, setReplacing] = useState(false);
  /** The view they just disagreed with, and what they say it got wrong. */
  const [objection, setObjection] = useState<{ approach: string; words: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const card = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  useEffect(() => {
    if (open && !narrow) card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open, narrow, asking, attempt, adding, again?.checking, replacing, feedback]);

  useSheet(open && narrow, card);

  if (!open) return null;

  /** From the usual points of view, or from one more. */
  async function evaluate(approach: string | null = null, name: string | null = null) {
    setAsking({ name });
    setAdding(false);
    setError(null);
    try {
      const wanted = (!feedback && aim.trim()) || null;
      const evaluation = await api.evaluate(at, turnIdx, approach, wanted);
      onFeedback((now) =>
        now
          ? { ...now, evaluation }
          : { turnIdx, ownView: null, aim: wanted, evaluation, attempts: [], disagreed: [] },
      );
      setAttempt(0);
    } catch (err) {
      setError(problem(err));
      setAdding(!!feedback);
    } finally {
      setAsking(null);
    }
  }

  async function check(e?: FormEvent) {
    e?.preventDefault();
    const words = again?.words.trim();
    if (!words || again?.checking) return;
    setAgain({ words, checking: true });
    setError(null);
    try {
      const evaluation = await api.sayAgain(at, turnIdx, words);
      onFeedback(
        (now) => now && { ...now, attempts: [...now.attempts, { text: words, evaluation }] },
      );
      setAttempt((feedback?.attempts.length ?? 0) + 1);
      setAgain(null);
    } catch (err) {
      setAgain({ words, checking: false });
      setError(problem(err));
    }
  }

  async function disagree(approach: string, on: boolean) {
    const mark = (disagreed: string[]) => onFeedback((now) => now && { ...now, disagreed });
    const before = feedback?.disagreed ?? [];
    setObjection(on ? { approach, words: "" } : null);
    mark(on ? [...before, approach] : before.filter((other) => other !== approach));
    try {
      mark((await api.disagree(at, turnIdx, approach, on)).disagreed);
    } catch (err) {
      mark(before);
      setError(problem(err));
    }
  }

  function ask(question: string, about: AboutReply) {
    if (narrow) onClose();
    onAskCoach(question, about);
  }

  const tries = feedback ? [{ text, evaluation: feedback.evaluation }, ...feedback.attempts] : [];
  const current = tries[Math.min(attempt, tries.length - 1)] ?? null;
  const views = current?.evaluation.views ?? [];
  const safety = views.some((view) => view.approach === "safety");
  const youThought = attempt === 0 && feedback?.ownView ? BAND_LABEL[feedback.ownView] : null;

  const reading = (
    <p className="eval-wait">
      <span className="shim">
        {asking?.name ? `${asking.name}: reading your reply…` : "Reading your reply…"}
      </span>
    </p>
  );
  const body = !feedback ? (
    asking ? (
      reading
    ) : (
      <form
        className="eval-step"
        onSubmit={(e) => {
          e.preventDefault();
          void evaluate();
        }}
      >
        <label className="eval-aim">
          <span>
            What did you want to do here? <small>Optional</small>
          </span>
          <input
            type="text"
            maxLength={300}
            autoComplete="off"
            value={aim}
            onChange={(e) => setAim(e.target.value)}
          />
        </label>
        <button className="small-btn main" type="submit">
          See the evaluation
        </button>
      </form>
    )
  ) : current ? (
    <div className="eval-result">
      {tries.length > 1 ? (
        <div className="eval-tries" role="group" aria-label="Your tries">
          {tries.map((_, n) => (
            <button
              key={n}
              type="button"
              aria-pressed={attempt === n}
              onClick={() => {
                setAttempt(n);
                setReplacing(false);
                setAdding(false);
              }}
            >
              {n === 0 ? "Your reply" : tries.length === 2 ? "Said again" : `Said again ${n}`}
            </button>
          ))}
        </div>
      ) : null}
      {attempt > 0 ? <p className="eval-words">&ldquo;{current.text}&rdquo;</p> : null}
      {attempt === 0 && feedback.aim ? (
        <p className="eval-why">What you wanted: &ldquo;{feedback.aim}&rdquo;</p>
      ) : null}
      <IssueLine issue={current.evaluation.issue} />
      {safety ? <p className="eval-why">Safety comes first here, whatever the approach.</p> : null}
      {youThought ? <p className="eval-why">You thought: {youThought}</p> : null}
      {views.map((view) => (
        <ViewOf
          key={`${attempt}-${view.approach}`}
          view={view}
          disagreed={attempt === 0 ? feedback.disagreed.includes(view.approach) : null}
          onDisagree={(on) => void disagree(view.approach, on)}
        >
          {attempt === 0 &&
          objection?.approach === view.approach &&
          feedback.disagreed.includes(view.approach) ? (
            <form
              className="eval-aim eval-objection"
              onSubmit={(e) => {
                e.preventDefault();
                const words = objection.words.trim();
                if (!words || coachBusy) return;
                setObjection(null);
                ask(
                  `I disagree with the ${view.name} rating (${scoreOf(view)}) of my reply “${excerpt(text)}”: ${words}`,
                  { text, tried: false, note: `${view.name}, ${scoreOf(view)}: ${view.note}` },
                );
              }}
            >
              <label htmlFor={`objection-${turnIdx}`}>
                What did it get wrong? <small>Optional</small>
              </label>
              <input
                id={`objection-${turnIdx}`}
                type="text"
                maxLength={500}
                autoComplete="off"
                value={objection.words}
                onChange={(e) => setObjection({ approach: view.approach, words: e.target.value })}
              />
              <button
                className="small-btn"
                type="submit"
                disabled={coachBusy || !objection.words.trim()}
              >
                Take it to the Coach
              </button>
            </form>
          ) : null}
        </ViewOf>
      ))}
      {asking ? reading : <Basis views={views} />}
      {adding && !asking ? (
        <div className="eval-step eval-more">
          <h4>From whose point of view?</h4>
          <ApproachChips
            without={views.map((item) => item.approach)}
            onPick={(approach, name) => void evaluate(approach, name)}
          />
          <button className="link quiet" type="button" onClick={() => setAdding(false)}>
            Cancel
          </button>
        </div>
      ) : null}
      {again ? (
        <form className="eval-again" onSubmit={(e) => void check(e)}>
          <label htmlFor={`again-${turnIdx}`}>
            Say it again in your own words. {first} won&rsquo;t see this.
          </label>
          <GrowingText
            id={`again-${turnIdx}`}
            autoFocus
            rows={2}
            maxLength={2000}
            value={again.words}
            disabled={again.checking}
            onChange={(e) => setAgain({ words: e.target.value, checking: false })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) void check(e);
            }}
          />
          <div>
            <button
              className="small-btn main"
              type="submit"
              disabled={again.checking || !again.words.trim()}
            >
              {again.checking ? <span className="shim">Reading it…</span> : "Evaluate this"}
            </button>
            {again.checking ? null : (
              <button className="small-btn" type="button" onClick={() => setAgain(null)}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : replacing ? (
        <div className="eval-acts" role="alert">
          <span>{first}&rsquo;s answer, and everything after it, will be replaced.</span>
          <button
            className="small-btn main"
            type="button"
            autoFocus
            onClick={() => {
              setReplacing(false);
              onClose();
              onSayInstead(current.text);
            }}
          >
            Replace
          </button>
          <button className="small-btn" type="button" onClick={() => setReplacing(false)}>
            Cancel
          </button>
        </div>
      ) : adding || asking ? null : (
        <div className="eval-acts">
          <button
            className="small-btn main"
            type="button"
            onClick={() => setAgain({ words: "", checking: false })}
          >
            Say it again
          </button>
          {attempt > 0 && canTakeBack ? (
            <button
              className="small-btn"
              type="button"
              disabled={busy}
              onClick={() => setReplacing(true)}
            >
              Say this to {first} instead
            </button>
          ) : null}
          {attempt === 0 && !safety ? (
            <button className="small-btn" type="button" onClick={() => setAdding(true)}>
              Another point of view
            </button>
          ) : null}
          <button
            className="small-btn"
            type="button"
            disabled={coachBusy}
            onClick={() =>
              ask(`What do you make of my reply “${excerpt(current.text)}”?`, {
                text: current.text,
                tried: attempt > 0,
                note: inWords(current.evaluation),
              })
            }
          >
            Ask the Coach
          </button>
        </div>
      )}
    </div>
  ) : null;

  const sheet = (
    <section
      ref={card}
      className={`eval${narrow ? " sheet" : " enter"}`}
      {...(narrow ? { role: "dialog", "aria-modal": true } : {})}
      aria-label="Evaluate this reply"
    >
      <header>
        <h3>{feedback ? "This reply" : "Evaluate this reply"}</h3>
        <button className="eval-close" type="button" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <div className="eval-body">
        {narrow ? <p className="bubble">{text}</p> : null}
        {body}
        {error ? (
          <p className="reply-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
  const page = narrow ? document.querySelector(".page") : null;
  return page
    ? createPortal(
        <>
          <button
            className="sheet-shade"
            data-shade=""
            type="button"
            aria-label="Close"
            onClick={onClose}
          />
          {sheet}
        </>,
        page,
      )
    : sheet;
}

/** What one point of view made of the reply. */
function ViewOf({
  view,
  disagreed,
  onDisagree,
  children,
}: {
  view: View;
  /** Null when it can't be marked: only the reply they really gave can. */
  disagreed: boolean | null;
  onDisagree: (on: boolean) => void;
  /** Goes right under the button, where they just pressed it. */
  children: ReactNode;
}) {
  return (
    <section className={`eval-view ${tintOf(view.approach)}`} aria-label={view.name}>
      <p className="eval-head">
        <span>{view.name}</span>
        {view.rating === undefined ? (
          <b className={`is-${view.band}`}>{BAND_LABEL[view.band]}</b>
        ) : (
          <span className="eval-score" role="img" aria-label={`${scoreOf(view)} out of 10`}>
            <b>{scoreOf(view)}</b>
            <i style={{ "--score": view.rating } as CSSProperties} />
          </span>
        )}
        {disagreed === null ? null : (
          <button
            className="link quiet"
            type="button"
            aria-pressed={disagreed}
            onClick={() => onDisagree(!disagreed)}
          >
            {disagreed ? "You disagree" : "Disagree"}
          </button>
        )}
      </p>
      {children}
      <p>{view.note}</p>
      {view.approach.startsWith("other:") ? (
        <p className="eval-why">This is the AI&rsquo;s general knowledge of {view.name}.</p>
      ) : null}
      {view.alternatives.length === 1 ? (
        <Alternative words={view.alternatives[0]!} />
      ) : (
        <Examples lines={view.alternatives} />
      )}
    </section>
  );
}

/** The evaluation when it's closed: every rating in a line, which opens it again. */
export function EvaluationLine({
  evaluation,
  onOpen,
}: {
  evaluation: Evaluation;
  onOpen: () => void;
}) {
  return (
    <button
      className="small-btn eval-line"
      type="button"
      aria-label="Open the evaluation"
      onClick={onOpen}
    >
      {evaluation.views.slice(0, 3).map((view) => (
        <span key={view.approach} className={tintOf(view.approach)}>
          {view.name}: <b>{scoreOf(view)}</b>
        </span>
      ))}
      {evaluation.views.length > 3 ? <span>+{evaluation.views.length - 3}</span> : null}
      <i aria-hidden="true">›</i>
    </button>
  );
}
