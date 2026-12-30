/**
 * A session as it goes: what was said, what is happening now, and everything
 * that can be done in it. One thing at a time: while the patient is answering,
 * or a reply is being taken back, nothing else is sent.
 */
import { useRef, useState } from "react";

import {
  api,
  type FullProfile,
  problem,
  type ProfileEdits,
  type ReplyFeedback,
  type Review,
  type SessionView,
  type Step,
} from "./api";
import { applyStep } from "./session-view";
import { useLatest } from "./use-latest";

/** Your words on their way, the patient leaving, a reply being taken back, or the patient being changed. */
export interface Doing {
  said: string | null;
  typing: boolean;
  changing?: boolean;
}

export type Feedback =
  | { is: "being-written" }
  | { is: "here"; review: Review }
  | { is: "failed"; why: string };

interface Outside {
  /** The words come back to the box, unless something else has been started there. */
  onWords: (words: string) => void;
  /** They stepped out of the role: the patient never heard it, and the Coach answers. */
  onAside: (said: string, answer: string) => void;
  /** The list of patients may say something else now. */
  onChanged: () => void;
}

export function useSession(opened: SessionView, { onWords, onAside, onChanged }: Outside) {
  const [session, show] = useState(opened);
  const [doing, setDoing] = useState<Doing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const latest = useLatest();
  /** Where what has just come begins. From there on it is being said; what's before it is only read. */
  const [newFrom, setNewFrom] = useState(opened.turns.length);

  /** The session as it is now, for what starts before the page has been drawn again. */
  const current = useRef(opened);
  function setSession(next: SessionView | ((now: SessionView) => SessionView)): void {
    current.current = typeof next === "function" ? next(current.current) : next;
    show(current.current);
  }

  /**
   * One thing at a time. The buttons wait on their own, but the Coach can be
   * asked for a change, or to end it, while the patient is still answering.
   */
  const last = useRef<Promise<unknown>>(Promise.resolve());
  function inTurn(job: (still: () => boolean) => Promise<void>): Promise<void> {
    const before = last.current;
    const mine = (async () => {
      await before;
      const still = latest();
      setError(null);
      try {
        await job(still);
      } finally {
        onChanged();
        if (still()) setDoing(null);
      }
    })();
    last.current = mine.catch(() => undefined);
    return mine;
  }

  /** The Coach's answer, if that is what came back instead of the patient's. */
  const asideIn = (result: Step) =>
    result.events.find((event) => event.kind === "coach")?.text ?? null;

  async function step(
    still: () => boolean,
    said: string | null,
    call: () => Promise<Step>,
  ): Promise<void> {
    setDoing({ said, typing: true });
    try {
      const result = await call();
      if (!still()) return;
      setNewFrom(current.current.turns.length);
      setSession((now) => applyStep(now, said, result));
      const aside = asideIn(result);
      if (said && aside) onAside(said, aside);
    } catch (err) {
      if (!still()) return;
      setError(problem(err));
      if (said) onWords(said);
    }
  }
  const send = (said: string) =>
    inTurn((still) => step(still, said, () => api.send(opened.id, said)));

  const end = (words: string | null = null) =>
    inTurn(async (still) => {
      // The reply it waited for may have ended the session.
      if (current.current.status === "ended") return;
      await step(still, words, () => api.endSession(opened.id, words));
    });

  /** The patient is different from their next reply on. Nobody can talk to them until it's done. Throws when it can't be done. Gives back which change it was, to look at. */
  async function change(how: string): Promise<string | null> {
    let changeId: string | null = null;
    await inTurn(async (still) => {
      setDoing({ said: null, typing: false, changing: true });
      ({ changeId } = await api.change(opened.patientId, how));
      const now = await api.getSession(opened.id);
      if (still()) setSession(now);
    });
    return changeId;
  }

  /** The same, with the profile rewritten by hand. */
  async function editProfile(edits: ProfileEdits): Promise<FullProfile> {
    let profile: FullProfile | null = null;
    await inTurn(async (still) => {
      setDoing({ said: null, typing: false, changing: true });
      profile = await api.editProfile(opened.patientId, edits);
      const now = await api.getSession(opened.id);
      if (still()) setSession(now);
    });
    return profile ?? api.profile(opened.patientId);
  }

  /** Time is up, but they'd rather carry on. */
  const keepTalking = () =>
    inTurn(async (still) => {
      setDoing({ said: null, typing: false });
      try {
        const now = await api.keepTalking(opened.id);
        if (still()) setSession(now);
      } catch (err) {
        if (still()) setError(problem(err));
      }
    });

  /** Back to before that reply. */
  const takeBack = (turnIdx: number) => goBack(() => api.takeBack(opened.id, turnIdx));

  /** Back to just before the goodbye. */
  const reopen = () => goBack(() => api.reopen(opened.id));

  const goBack = (call: () => Promise<{ text: string | null; session: SessionView }>) =>
    inTurn(async (still) => {
      setDoing({ said: null, typing: false });
      try {
        const back = await call();
        if (!still()) return;
        setSession(back.session);
        setFeedback(null);
        if (back.text !== null) onWords(back.text);
      } catch (err) {
        if (still()) setError(problem(err));
      }
    });

  /** Back to before that reply, with other words said there. */
  const sayInstead = (turnIdx: number, words: string) =>
    inTurn(async (still) => {
      const before = current.current;
      const kept = before.turns.filter((turn) => turn.idx < turnIdx);
      setDoing({ said: words, typing: true });
      setNewFrom(before.turns.length); // If it all comes back, none of it is said again.
      setSession({ ...before, status: "open", turns: kept });
      try {
        const result = await api.sayInstead(opened.id, turnIdx, words);
        if (!still()) return;
        setSession(result.session);
        const aside = asideIn(result);
        if (aside) onAside(words, aside); // The patient never heard it, so the session is as it was.
        else {
          setNewFrom(kept.length);
          setFeedback(null);
        }
      } catch (err) {
        if (!still()) return;
        // Nothing changes until the new answer is there, so this is what the session still is.
        setSession(before);
        setError(problem(err));
        onWords(words);
      }
    });

  async function getFeedback(): Promise<void> {
    const still = latest();
    setFeedback({ is: "being-written" });
    try {
      const review = await api.review(opened.id);
      if (still()) setFeedback({ is: "here", review });
    } catch (err) {
      if (still()) setFeedback({ is: "failed", why: problem(err) });
    }
  }

  /** An evaluation of one reply came, or changed. */
  function evaluated(
    turnIdx: number,
    text: string,
    update: (now: ReplyFeedback | null) => ReplyFeedback | null,
  ): void {
    setSession((now) => {
      // It may have been taken back while the evaluation was being written.
      if (!now.turns.some((turn) => turn.idx === turnIdx && turn.text === text)) return now;
      const entry = update(now.evaluations.find((other) => other.turnIdx === turnIdx) ?? null);
      return {
        ...now,
        evaluations: [
          ...now.evaluations.filter((other) => other.turnIdx !== turnIdx),
          ...(entry ? [entry] : []),
        ],
      };
    });
  }

  // Feedback is about the session as it is, so nothing is taken back while it's being written.
  return {
    session,
    newFrom,
    doing,
    busy: doing !== null || feedback?.is === "being-written",
    error,
    feedback,
    send,
    end,
    change,
    editProfile,
    keepTalking,
    takeBack,
    reopen,
    sayInstead,
    getFeedback,
    evaluated,
  };
}
