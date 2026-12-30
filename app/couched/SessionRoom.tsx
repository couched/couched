/**
 * A session: you and the patient in the middle, the Coach in their own panel
 * beside it. The two never share a box, so nothing meant for one reaches the
 * other. When the session ends nothing is judged on its own: you ask for an
 * evaluation of a reply, or feedback on the whole session.
 */
import { type RefObject, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

import {
  api,
  type CoachAnswer,
  type FullProfile as Profile,
  type ProfileEdits,
  type SessionView,
} from "./api";
import { CoachPanel, useCoachChat } from "./CoachPanel";
import { Composer } from "./Composer";
import { FullProfile } from "./FullProfile";
import { coachAsks } from "./hints";
import { LastTime } from "./LastTime";
import { firstName, initialOf } from "./names";
import { ReopenSession } from "./ReopenSession";
import { Reply } from "./Reply";
import { ReviewCard } from "./ReviewCard";
import { useStayAtEnd } from "./room-to-write";
import { Said, Saying } from "./Said";
import { palette } from "./session-view";
import { SessionMenu } from "./SessionMenu";
import { canSpeak, partsOf } from "./speaking";
import { type Doing, type Feedback, useSession } from "./use-session";
import { WhatChanged } from "./WhatChanged";

interface Props {
  opened: SessionView;
  /** The patient's latest session: only that one can be taken back into. */
  latest: boolean;
  coachOpen: boolean;
  onCoachOpen: (open: boolean) => void;
  /** Until the next one is there, or couldn't be started. */
  onNext: () => Promise<void>;
  onPractise: (skill: string) => void;
  onChanged: () => void;
  /** Another session with them. */
  onOther: (sessionId: string, latest: boolean) => void;
  /** This session is gone, or the patient with all of theirs. */
  onDeleted: (what: "session" | "patient") => void;
  /** The Coach was asked for something that happens outside this session. */
  onCoachAction: (answer: CoachAnswer) => void;
}

type Turn = SessionView["turns"][number];
/** Other words said at the same place are another line. */
const lineOf = ({ idx, text }: Turn) => `${idx}-${text}`;

const WHAT_TO_SAY = "What could I say?";

const focusSoon = (box: RefObject<HTMLTextAreaElement | null>) =>
  void setTimeout(() => box.current?.focus(), 50);

export function SessionRoom({
  opened,
  latest,
  coachOpen,
  onCoachOpen,
  onNext,
  onPractise,
  onChanged,
  onOther,
  onDeleted,
  onCoachAction,
}: Props) {
  const [text, setText] = useState("");
  /** On the way to the next session: their week is being written. */
  const [passing, setPassing] = useState(false);
  /** Looking at what one change did, or all of them. */
  const [changes, setChanges] = useState<{ id: string | null } | null>(null);
  /** Asked to end it: anything to say to them first? */
  const [ending, setEnding] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const coachBox = useRef<HTMLTextAreaElement>(null);
  const talk = useSession(opened, {
    onWords: (words) => {
      setText((now) => now || words); // Never over something half written.
      focusSoon(box);
    },
    onAside: (question, answer) => {
      coach.say({ question, answer });
      onCoachOpen(true);
      focusSoon(coachBox);
    },
    onChanged,
  });
  const { session, newFrom, doing, busy, error, feedback } = talk;
  const coach = useCoachChat(
    { sessionId: opened.id, sceneId: null },
    opened.coachNotes,
    async (answer) => {
      if (answer.action === "end_session") {
        setEnding(false);
        await talk.end();
      } else if (answer.action === "change_patient" && answer.change)
        return talk.change(answer.change);
      else if (answer.action === "show_changes") setChanges({ id: null });
      else onCoachAction(answer);
      return null;
    },
  );

  /** Whether the line at this place is one the patient is saying now. */
  const beingSaid = (n: number) =>
    n >= newFrom && session.turns[n]?.speaker === "patient" && canSpeak();

  const first = firstName(session.patientName);
  const ended = session.status === "ended";
  const replies = session.turns.filter((turn) => turn.speaker === "therapist");
  const lastWords = session.turns.findLast((turn) => turn.speaker === "patient");
  const lastChange = session.turns.findLast((turn) => turn.changeId);
  /** The latest change, when they had already said something: what they said stays, and may not fit any more. */
  const toldBefore =
    latest &&
    !ended &&
    session.turns.some((turn) => turn.speaker === "patient" && turn.idx < (lastChange?.idx ?? 0))
      ? lastChange
      : null;
  const placeholder = ending
    ? `Last words to ${first}, if you like`
    : placeholderFor(session, first, replies.length > 0);
  const send = (said: string) => {
    setText("");
    setEnding(false);
    void (ending ? talk.end(said) : talk.send(said));
  };
  const { thread, feedbackAt } = useScrolling({
    turns: session.turns.length,
    fromTheTop: ended && !session.stopped,
    doing,
    error,
    feedback,
  });
  useEffect(() => {
    if (!ended && window.matchMedia("(hover: hover)").matches) box.current?.focus();
  }, [ended]);

  const changeThem = (how: string) =>
    void coach.carry(`Make ${first} ${how}`, `Changing ${first}…`, async () => {
      const changeId = await talk.change(how);
      return { answer: "Done. You’ll notice from the next reply.", changeId };
    });
  /** Five ways to answer what they last said, in the Coach's panel, where they stay. */
  const suggest = () => {
    onCoachOpen(true);
    void coach.carry(WHAT_TO_SAY, "Finding five ways to answer…", () => api.suggest(session.id));
  };
  /** What was in the box before a line was put there, so picking another replaces only the line. */
  const placed = useRef<{ own: string; whole: string } | null>(null);
  /** One of them in the box: theirs to change, and nothing is sent until they send it. What they had begun stays above it. */
  const use = (words: string) => {
    const own = placed.current?.whole === text ? placed.current.own : text.trimEnd();
    const whole = own ? `${own}\n\n${words}` : words;
    placed.current = { own, whole };
    setText(whole);
    onCoachOpen(false);
    focusSoon(box);
  };
  /** The question from the feedback, asked by the Coach, for them to answer. */
  const answerIt = (question: string) => {
    coach.say({ question: null, answer: question });
    onCoachOpen(true);
    focusSoon(coachBox);
  };

  return (
    <>
      <section
        className={`panel-chat ${palette(session.patientId)}`}
        aria-label={`Session with ${session.patientName}`}
      >
        <Heading
          session={session}
          first={first}
          busy={busy}
          ending={ending}
          onEnd={() => {
            setEnding(true);
            if (window.matchMedia("(hover: hover)").matches) focusSoon(box);
          }}
          onCoach={() => onCoachOpen(true)}
          onEdit={talk.editProfile}
          more={
            <SessionMenu
              session={session}
              first={first}
              latest={latest}
              busy={busy}
              onOther={onOther}
              onDeleted={onDeleted}
            />
          }
        />
        <div className="scroll" ref={thread}>
          <div
            className="convo"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label={`You and ${first}`}
          >
            <p className="room-note">
              <b>
                {session.patientName}, {session.about}.
              </b>
              {session.cameAbout ? ` ${first} came about ${session.cameAbout}.` : null}
            </p>
            {session.previousSessionId ? (
              <LastTime sessionId={session.previousSessionId} first={first} />
            ) : null}
            {session.turns.map((turn, n) => {
              if (turn.speaker === "note") {
                const last = session.turns[n - 1];
                // "Ruth leaves." waits until Ruth has finished.
                return last && beingSaid(n - 1) ? (
                  <p
                    key={lineOf(turn)}
                    className="room-note enter"
                    style={{ animationDelay: `${partsOf(last.text).takes}ms` }}
                  >
                    {turn.text}
                  </p>
                ) : (
                  <p key={lineOf(turn)} className="room-note">
                    {turn.text}
                    {turn.changeId ? (
                      <>
                        {" "}
                        <button
                          className="link"
                          type="button"
                          onClick={() => setChanges({ id: turn.changeId ?? null })}
                        >
                          What changed
                        </button>
                      </>
                    ) : null}
                    {turn === toldBefore ? (
                      <span className="aside">
                        If {first} already told you something that doesn&rsquo;t fit now, press{" "}
                        <b>Take back</b> under the reply of yours that led to it. Your change stays.
                      </span>
                    ) : null}
                  </p>
                );
              }
              if (turn.speaker === "patient") {
                return (
                  <div key={lineOf(turn)} className="pt enter">
                    <span className="avatar sm" aria-hidden="true">
                      {initialOf(session.patientName)}
                    </span>
                    <p>
                      <span className="visually-hidden">{first}: </span>
                      {turn.nonverbal ? <span className="cue">{turn.nonverbal}</span> : null}
                      {beingSaid(n) ? <Saying text={turn.text} /> : <Said text={turn.text} />}
                    </p>
                  </div>
                );
              }
              return (
                <Reply
                  key={lineOf(turn)}
                  at={{ sessionId: session.id }}
                  turnIdx={turn.idx}
                  text={turn.text}
                  first={first}
                  ended={ended}
                  feedback={session.evaluations.find((entry) => entry.turnIdx === turn.idx) ?? null}
                  hasMoreAfter={ended || replies.at(-1)?.idx !== turn.idx}
                  canTakeBack={latest}
                  busy={busy}
                  onFeedback={(change) => talk.evaluated(turn.idx, turn.text, change)}
                  onTakeBack={() => void talk.takeBack(turn.idx)}
                  onSayInstead={(words) => void talk.sayInstead(turn.idx, words)}
                  coachBusy={coach.asking}
                  onAskCoach={(question, about) => {
                    onCoachOpen(true);
                    void coach.ask(question, {
                      ...about,
                      after:
                        session.turns.findLast(
                          (earlier) => earlier.speaker === "patient" && earlier.idx < turn.idx,
                        )?.text ?? null,
                    });
                  }}
                />
              );
            })}
            {doing ? <Now doing={doing} first={first} /> : null}
            {error ? (
              <p className="room-note bad" role="alert">
                {error}
              </p>
            ) : null}
            {feedback ? (
              <div ref={feedbackAt} className="feedback-at">
                {feedback.is === "here" ? (
                  <ReviewCard
                    review={feedback.review}
                    onPractise={onPractise}
                    onAnswer={answerIt}
                  />
                ) : feedback.is === "failed" ? (
                  <p className="room-note bad" role="alert">
                    {feedback.why}
                  </p>
                ) : (
                  <p className="room-note">
                    <span className="shim">Reading the whole session. About half a minute…</span>
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>

        <div className="dock">
          {ended ? (
            <div className="ended-bar">
              {replies.length && (!feedback || feedback.is === "failed") ? (
                <button className="btn" type="button" onClick={() => void talk.getFeedback()}>
                  {feedback ? "Try the feedback again" : "Feedback on the whole session"}
                </button>
              ) : null}
              {session.stopped ? null : (
                <button
                  className="ghost"
                  type="button"
                  disabled={passing}
                  onClick={() => {
                    setPassing(true);
                    void onNext().finally(() => setPassing(false));
                  }}
                >
                  {passing ? (
                    <span className="shim">Time goes by…</span>
                  ) : (
                    `Next session with ${first}`
                  )}
                </button>
              )}
              {session.walkedOut ? null : (
                <ReopenSession
                  session={session}
                  first={first}
                  latest={latest}
                  busy={busy}
                  onReopen={() => void talk.reopen()}
                  onOther={onOther}
                />
              )}
            </div>
          ) : (
            <>
              {ending ? (
                <div
                  className="ending"
                  role="group"
                  aria-label="End the session?"
                  data-only-here=""
                >
                  <button className="ghost" type="button" onClick={() => setEnding(false)}>
                    Keep going
                  </button>
                  <button
                    className="ghost danger"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      // Whatever is in the box stays there, unsaid.
                      setEnding(false);
                      void talk.end();
                    }}
                  >
                    End it
                  </button>
                  {text.trim() ? (
                    <button
                      className="btn"
                      type="button"
                      disabled={busy}
                      onClick={() => send(text.trim())}
                    >
                      Say it and end
                    </button>
                  ) : null}
                </div>
              ) : lastWords ? (
                <div className="could">
                  {session.phase === "closing" ? (
                    <button
                      className="small-btn"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void talk.keepTalking();
                        if (window.matchMedia("(hover: hover)").matches) focusSoon(box);
                      }}
                    >
                      Keep talking
                    </button>
                  ) : null}
                  <button
                    className="small-btn"
                    type="button"
                    disabled={busy || coach.asking}
                    onClick={suggest}
                  >
                    {WHAT_TO_SAY}
                  </button>
                </div>
              ) : null}
              <Composer
                id="say"
                label={placeholder}
                placeholder={placeholder}
                text={text}
                busy={busy}
                box={box}
                onText={setText}
                onSend={send}
              />
            </>
          )}
          <p className="under">
            {underneath(session, first, replies.length > 0)}{" "}
            <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">
              Find a helpline
            </a>
          </p>
        </div>
      </section>

      <CoachPanel
        chat={coach}
        asks={coachAsks({
          status: session.status,
          phase: session.phase,
          number: session.number,
          replies: replies.length,
          first,
        })}
        onChange={changeThem}
        onWhatChanged={(id) => setChanges({ id })}
        {...(ended ? {} : { onUse: use })}
        lastLine={lastWords ? { name: first, text: lastWords.text, turnIdx: lastWords.idx } : null}
        open={coachOpen}
        onOpen={onCoachOpen}
        box={coachBox}
      />
      {changes ? (
        <WhatChanged
          patientId={session.patientId}
          first={first}
          changeId={changes.id}
          onClose={() => setChanges(null)}
        />
      ) : null}
    </>
  );
}

function placeholderFor({ phase }: SessionView, first: string, begun: boolean): string {
  if (phase === "closing") return `Say goodbye to ${first}`;
  return begun ? `Reply to ${first}` : `Say hello to ${first}`;
}

function underneath(
  { status, phase, stopped, walkedOut }: SessionView,
  first: string,
  begun: boolean,
): string {
  if (stopped && !begun) return `Reopen the session to try again with ${first}.`;
  if (stopped)
    return `Take back a reply${walkedOut ? "" : ", or reopen the session,"} to try again with ${first}.`;
  if (status === "ended")
    return begun
      ? "Evaluate any reply above, or see how it landed."
      : "Invented patient; not therapy.";
  if (phase === "closing") return `Time’s up. Say goodbye to ${first}, or keep talking.`;
  return "Invented patient; not therapy.";
}

/** New words are scrolled to; feedback is long, so its top is brought into view instead. */
function useScrolling({
  turns,
  fromTheTop,
  doing,
  error,
  feedback,
}: {
  turns: number;
  fromTheTop: boolean;
  doing: Doing | null;
  error: string | null;
  feedback: Feedback | null;
}) {
  const thread = useRef<HTMLDivElement>(null);
  const feedbackAt = useRef<HTMLDivElement>(null);
  const firstTime = useRef(true);
  useStayAtEnd(thread);
  const toTheEnd = useEffectEvent(() => {
    // An old session opens at the top, to be read; a running one, or one they didn't come back from, at the latest words.
    const el = thread.current;
    if (!(firstTime.current && fromTheTop))
      el?.scrollTo({ top: el.scrollHeight, behavior: firstTime.current ? "auto" : "smooth" });
    firstTime.current = false;
  });
  useEffect(() => toTheEnd(), [turns, doing, error]);
  useEffect(() => {
    if (feedback) feedbackAt.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [feedback]);
  return { thread, feedbackAt };
}

/** Who it is, the email they sent, and ending it. */
function Heading({
  session,
  first,
  busy,
  ending,
  onEnd,
  onCoach,
  onEdit,
  more,
}: {
  session: SessionView;
  first: string;
  busy: boolean;
  /** Being asked about, down by the box. */
  ending: boolean;
  onEnd: () => void;
  onCoach: () => void;
  onEdit: (edits: ProfileEdits) => Promise<Profile>;
  more: ReactNode;
}) {
  const [emailOpen, setEmailOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  return (
    <>
      <div className="ph">
        <div className="ph-who">
          <span className="avatar" aria-hidden="true">
            {initialOf(session.patientName)}
          </span>
          <div>
            <b>{session.patientName}</b>
            <small>
              <span>{session.about}</span>
              <button
                className="link"
                type="button"
                aria-expanded={emailOpen}
                onClick={() => setEmailOpen((now) => !now)}
              >
                {emailOpen ? "Close email" : "Read email"}
              </button>
              <button className="link" type="button" onClick={() => setProfileOpen(true)}>
                Full profile
              </button>
            </small>
          </div>
        </div>
        <div className="ph-right">
          <>
            <button className="ghost beside-open" type="button" onClick={onCoach}>
              Coach
            </button>
            {ending || session.status === "ended" ? null : (
              <button
                className="ghost"
                type="button"
                aria-label="End session"
                disabled={busy}
                onClick={onEnd}
              >
                End<span className="when-wide"> session</span>
              </button>
            )}
            {more}
          </>
        </div>
      </div>
      {profileOpen ? (
        <FullProfile
          patientId={session.patientId}
          first={first}
          talking={session.status === "open"}
          onEdit={onEdit}
          onClose={() => setProfileOpen(false)}
        />
      ) : null}
      {emailOpen ? (
        <p className="their-email enter">
          <b>Sent before the first session</b>
          {session.email}
        </p>
      ) : null}
    </>
  );
}

/** What is happening right now: your words on their way, and the patient about to answer. */
function Now({ doing, first }: { doing: Doing; first: string }) {
  return (
    <>
      {doing.said ? (
        <div className="you enter">
          <p className="bubble">{doing.said}</p>
        </div>
      ) : null}
      {doing.typing ? (
        <div className="typing enter">
          <span className="avatar sm" aria-hidden="true">
            {initialOf(first)}
          </span>
          <span>
            <i />
            <i />
            <i />
            <span className="visually-hidden">{first} is replying</span>
          </span>
        </div>
      ) : null}
      {doing.changing ? (
        <p className="room-note">
          <span className="shim">Changing {first}…</span>
        </p>
      ) : null}
    </>
  );
}
