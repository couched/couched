/**
 * One of your replies, and what you can do about it: evaluate it, take it back
 * so it goes on from before it, and, after a session, see how it landed. The
 * same in a session and in a practice scene. Nothing is judged until you ask, and everything that opens closes.
 */
import { useEffect, useRef, useState } from "react";

import type { ReplyFeedback, ReplyPlace } from "./api";
import { type AboutReply, EvaluateCard, EvaluationLine } from "./EvaluateCard";
import { Landed } from "./Landed";

interface Props {
  at: ReplyPlace;
  turnIdx: number;
  text: string;
  first: string;
  feedback: ReplyFeedback | null;
  ended: boolean;
  /** Whether more was said after the patient's answer to this, so taking it back removes that too. */
  hasMoreAfter: boolean;
  canTakeBack: boolean;
  busy: boolean;
  onFeedback: (change: (now: ReplyFeedback | null) => ReplyFeedback | null) => void;
  onTakeBack: () => void;
  /** Goes back to before this reply and says these words there. */
  onSayInstead: (words: string) => void;
  onAskCoach: (question: string, about: AboutReply) => void;
  coachBusy: boolean;
}

export function Reply({
  at,
  turnIdx,
  text,
  first,
  feedback,
  ended,
  hasMoreAfter,
  canTakeBack,
  busy,
  onFeedback,
  onTakeBack,
  onSayInstead,
  onAskCoach,
  coachBusy,
}: Props) {
  const [evaluating, setEvaluating] = useState(false);
  const [landing, setLanding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirming || landing)
      root.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [confirming, landing]);

  return (
    <div className={`you enter reply${evaluating || landing ? " evaluated" : ""}`} ref={root}>
      <p className="bubble">
        <span className="visually-hidden">You: </span>
        {text}
      </p>
      {confirming ? (
        <div className="reply-confirm" role="alert">
          <span>This removes everything after it too.</span>
          <button
            className="small-btn main"
            type="button"
            autoFocus
            onClick={() => {
              setConfirming(false);
              onTakeBack();
            }}
          >
            Take back
          </button>
          <button className="small-btn" type="button" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="reply-acts">
          {canTakeBack ? (
            <button
              className="small-btn"
              type="button"
              disabled={busy}
              onClick={() => (hasMoreAfter ? setConfirming(true) : onTakeBack())}
            >
              <svg aria-hidden="true">
                <use href="#i-undo" />
              </svg>
              Take back
            </button>
          ) : null}
          {ended ? (
            <button
              className="small-btn"
              type="button"
              aria-expanded={landing}
              onClick={() => setLanding((now) => !now)}
            >
              How it landed
            </button>
          ) : null}
          {feedback && !evaluating ? (
            <EvaluationLine evaluation={feedback.evaluation} onOpen={() => setEvaluating(true)} />
          ) : (
            <button
              className="small-btn"
              type="button"
              aria-expanded={evaluating}
              onClick={() => setEvaluating((now) => !now)}
            >
              Evaluate
            </button>
          )}
        </div>
      )}
      {landing && "sessionId" in at ? (
        <Landed sessionId={at.sessionId} turnIdx={turnIdx} first={first} />
      ) : null}
      <EvaluateCard
        open={evaluating}
        onClose={() => setEvaluating(false)}
        at={at}
        turnIdx={turnIdx}
        text={text}
        first={first}
        feedback={feedback}
        canTakeBack={canTakeBack}
        busy={busy}
        onFeedback={onFeedback}
        onSayInstead={onSayInstead}
        onAskCoach={onAskCoach}
        coachBusy={coachBusy}
      />
    </div>
  );
}
