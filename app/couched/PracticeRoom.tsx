/**
 * Practising one skill: choose it and who with, then a few lines, and your
 * reply. They answer and you see how it did. Carry on from there, take a reply
 * back, evaluate it as in a session, or meet the next person. The Coach is
 * beside it. The address says which scene is open, so it's
 * still there after a reload.
 */
import { type ReactNode, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import {
  api,
  type CoachAnswer,
  type Judged,
  type OwnSkill,
  type PatientSummary,
  problem,
  type ReplyFeedback,
  type Scene,
  type SceneFile,
  type Skill,
} from "./api";
import { CoachPanel, useCoachChat } from "./CoachPanel";
import { Composer } from "./Composer";
import type { AboutReply } from "./EvaluateCard";
import { BAND_LABEL, Examples, IssueLine } from "./Evaluation";
import { practiceAsks } from "./hints";
import { initialOf } from "./names";
import { Reply } from "./Reply";
import { useStayAtEnd } from "./room-to-write";
import { Said, Saying } from "./Said";
import { palette } from "./session-view";
import { SkillPicker } from "./SkillPicker";
import { canSpeak } from "./speaking";
import { ANYONE, asAsked, type With } from "./WithWho";

/** One reply and what came of it; without a result it's still being answered. */
interface Try {
  idx: number;
  text: string;
  result: Judged | null;
  feedback: ReplyFeedback | null;
  /** Just said, so it comes letter by letter, as in a session. */
  isNew?: boolean;
}
const NOT_YET = -1;

const asTries = (attempts: SceneFile["attempts"]): Try[] =>
  attempts.map(({ idx, text, result, feedback }) => ({ idx, text, result, feedback }));

/** What a scene is for: a skill's id, one of their own, or null for any. */
type Chosen = string | OwnSkill | null;

interface Props {
  /** Suggested by feedback or the Coach: picked in the list, not started. */
  suggested: string | null;
  /** The scene in the address, if any. */
  sceneId: string | null;
  /** Theirs, latest first: a scene can be with one of them. */
  patients: PatientSummary[];
  coachOpen: boolean;
  onCoachOpen: (open: boolean) => void;
  onTint: (tint: string) => void;
  /** A new scene is here, or the list is wanted: the address follows. */
  onScene: (id: string | null) => void;
  /** The Coach was asked for something that happens outside practice. */
  onCoachAction: (answer: CoachAnswer) => void;
}

export function PracticeRoom({
  suggested,
  sceneId,
  patients,
  coachOpen,
  onCoachOpen,
  onTint,
  onScene,
  onCoachAction,
}: Props) {
  const [picked, setPicked] = useState(suggested);
  const [skills, setSkills] = useState<Skill[] | null>(null);
  const [written, setWritten] = useState<OwnSkill[]>([]);
  const [scene, setScene] = useState<Scene | null>(null);
  const [skill, setSkill] = useState<Chosen>(null);
  const [withWho, setWithWho] = useState<With>(ANYONE);
  /** Writing a new scene, or opening an old one. */
  const [making, setMaking] = useState<"new" | "old" | null>(sceneId ? "old" : null);
  const [tries, setTries] = useState<Try[]>([]);
  const [goingBack, setGoingBack] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const coachBox = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  useStayAtEnd(thread);
  /** The scene last asked for: an answer about an earlier one is ignored. */
  const turn = useRef(0);

  const coach = useCoachChat({ sessionId: null, sceneId: scene?.id ?? null }, [], (asked) => {
    if (asked.action === "practise_skill") {
      setPicked(asked.skill);
      if (scene) backToList();
    } else onCoachAction(asked);
    return null;
  });

  const readSkills = useCallback(() => {
    void (async () => {
      try {
        const list = await api.listSkills();
        setSkills(list.skills);
        setWritten(list.own);
      } catch (err) {
        setError(problem(err));
      }
    })();
  }, []);
  useEffect(readSkills, [readSkills]);

  const focusBox = () => {
    if (window.matchMedia("(hover: hover)").matches) setTimeout(() => box.current?.focus(), 50);
  };
  function show(next: Scene, chosen: Chosen, before: Try[] = []) {
    setScene(next);
    setSkill(chosen);
    setTries(before);
    setMaking(null);
    onTint(palette(next.id));
  }

  async function start(chosen: Chosen, who: With) {
    const mine = ++turn.current;
    setSkill(chosen);
    setWithWho(who);
    setMaking("new");
    setScene(null);
    setTries([]);
    setText("");
    setError(null);
    coach.reset([]);
    try {
      const made = await api.startPractice(chosen, asAsked(who));
      if (mine !== turn.current) return;
      show(made, chosen);
      onScene(made.id);
      focusBox();
    } catch (err) {
      if (mine === turn.current) setError(problem(err));
    }
  }

  function backToList() {
    turn.current++;
    setMaking(null);
    setScene(null);
    setTries([]);
    setError(null);
    coach.reset([]);
    onTint("quiet");
    onScene(null);
  }

  // The address changed: another scene, or back to the list.
  const here = useRef<string | null>(null);
  here.current = scene?.id ?? null;
  const follow = useEffectEvent(async (id: string | null) => {
    if (id === here.current) return;
    const mine = ++turn.current;
    setScene(null);
    setTries([]);
    setText("");
    setError(null);
    setMaking(id ? "old" : null);
    coach.reset([]);
    if (!id) return onTint("quiet");
    try {
      const file = await api.getScene(id);
      if (mine !== turn.current) return;
      show(file, file.blind ? null : (file.own ?? file.skill?.id ?? null), asTries(file.attempts));
      setWithWho({
        who: file.withWho?.who ?? "",
        patient: file.withWho?.patientId
          ? { id: file.withWho.patientId, name: file.name, oneLine: file.who }
          : null,
      });
      coach.reset(file.coachNotes);
    } catch {
      if (mine === turn.current) onScene(null);
    }
  });
  useEffect(() => void follow(sceneId), [sceneId]);

  useEffect(() => {
    if (scene || error)
      thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: "smooth" });
  }, [scene, tries, error]);

  const last = tries.at(-1) ?? null;
  const waiting = !!last && !last.result;
  const own = skill && typeof skill === "object" ? skill : null;
  /** Only their reaction was asked for: nothing is rated. */
  const reactionOnly = !!own && own.good === null;

  /** Says it; with `insteadOf`, in place of that reply and all that came after it. */
  async function answer(said: string, insteadOf?: number) {
    if (!scene || waiting || goingBack) return;
    const mine = turn.current;
    const before = tries;
    const kept = insteadOf === undefined ? tries : tries.filter(({ idx }) => idx < insteadOf);
    if (insteadOf === undefined) setText("");
    setError(null);
    setTries([...kept, { idx: NOT_YET, text: said, result: null, feedback: null }]);
    try {
      const { idx, feedback, ...result } = await api.answerPractice(scene.id, said, insteadOf);
      if (mine !== turn.current) return;
      setTries([...kept, { idx, text: said, result, feedback, isNew: canSpeak() }]);
      setScene((now) => now && { ...now, skill: result.skill });
      if (reactionOnly) focusBox();
    } catch (err) {
      if (mine !== turn.current) return;
      setTries(before);
      setText((now) => now || said);
      setError(problem(err));
    }
  }

  async function takeBack(idx: number) {
    if (!scene || waiting || goingBack) return;
    const mine = turn.current;
    setGoingBack(true);
    setError(null);
    try {
      const back = await api.takeBackPractice(scene.id, idx);
      if (mine !== turn.current) return;
      setTries(asTries(back.scene.attempts));
      setText((now) => now || back.text);
      focusBox();
    } catch (err) {
      if (mine === turn.current) setError(problem(err));
    } finally {
      setGoingBack(false);
    }
  }

  const evaluated = (idx: number, to: (now: ReplyFeedback | null) => ReplyFeedback | null) =>
    setTries((list) =>
      list.map((item) => (item.idx === idx ? { ...item, feedback: to(item.feedback) } : item)),
    );

  const choosing = !scene && !making;
  // Asked for any skill, it's only named once they've answered.
  const revealed = scene?.skill?.name ?? null;
  const title = choosing
    ? "Practise one skill"
    : own
      ? own.name
      : skill
        ? (skills?.find((item) => item.id === skill)?.name ?? scene?.skill?.name ?? "Practice")
        : making === "old"
          ? "Practice"
          : (revealed ?? "Any skill");
  const tint = scene ? palette(scene.id) : "";
  const person = scene ? (
    <span className="avatar sm" aria-hidden="true">
      {initialOf(scene.name)}
    </span>
  ) : null;
  const asks = scene
    ? practiceAsks({
        tried: tries.some((item) => item.result),
        secret: skill === null && !revealed,
        name: scene.name,
        rated: !reactionOnly,
      })
    : {
        title: "Not sure what to practise?",
        pointOfView: null,
        questions: ["What should I practise next?", "Which skills matter most early on?"],
      };

  return (
    <>
      <section className={`panel-chat ${tint}`} aria-label={`Practice: ${title}`}>
        <div className={`ph${choosing ? "" : " practising"}`}>
          <div className="ph-who">
            <b>{title}</b>
          </div>
          <div className="ph-right">
            <button className="ghost beside-open" type="button" onClick={() => onCoachOpen(true)}>
              Coach
            </button>
            {choosing ? null : (
              <button className="ghost" type="button" onClick={backToList}>
                All skills
              </button>
            )}
            {scene ? (
              <button
                className="ghost"
                type="button"
                disabled={waiting}
                onClick={() => void start(skill, withWho)}
              >
                {withWho.patient ? "Another moment" : "Next person"}
              </button>
            ) : null}
          </div>
        </div>
        <div className="scroll" ref={thread}>
          <div
            className="convo"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label="The scene"
          >
            {choosing ? (
              <SkillPicker
                skills={skills}
                written={written}
                picked={picked}
                patients={patients}
                onStart={(chosen, who) => void start(chosen, who)}
              />
            ) : null}
            {scene ? (
              <>
                <p className="room-note">
                  <b>
                    {scene.name}, {scene.who}.
                  </b>{" "}
                  {scene.before}
                </p>
                {skill === null && !revealed ? (
                  <p className="room-note">You&rsquo;ll see which skill this is after you reply.</p>
                ) : null}
                {scene.lines.map((line, n) =>
                  line.speaker === "patient" ? (
                    <div key={n} className="pt enter">
                      {person}
                      <p>
                        <span className="visually-hidden">{scene.name}: </span>
                        <Said text={line.text} />
                      </p>
                    </div>
                  ) : (
                    <div key={n} className="you enter">
                      <p className="bubble">
                        <span className="visually-hidden">You: </span>
                        {line.text}
                      </p>
                    </div>
                  ),
                )}
                {tries.map((item, n) => (
                  <Attempt
                    key={item.idx}
                    item={item}
                    sceneId={scene.id}
                    name={scene.name}
                    person={person}
                    latest={n === tries.length - 1}
                    busy={waiting || goingBack}
                    judgedOnOwn={!!own}
                    surprise={skill === null && n === 0}
                    onFeedback={(change) => evaluated(item.idx, change)}
                    onTakeBack={() => void takeBack(item.idx)}
                    onSayInstead={(words) => void answer(words, item.idx)}
                    coachBusy={coach.asking}
                    onAskCoach={(question, about) => {
                      onCoachOpen(true);
                      void coach.ask(question, {
                        ...about,
                        after:
                          tries[n - 1]?.result?.answer ??
                          scene.lines.findLast((line) => line.speaker === "patient")?.text ??
                          null,
                      });
                    }}
                  />
                ))}
              </>
            ) : making && !error ? (
              <p className="room-note">
                <span className="shim">
                  {making === "new" ? "Writing a scene…" : "Opening the scene…"}
                </span>
              </p>
            ) : null}
            {error ? (
              <div className="room-note bad" role="alert">
                <p>{error}</p>
                {scene ? null : (
                  <button
                    className="small-btn"
                    type="button"
                    onClick={() => {
                      if (making === "new") void start(skill, withWho);
                      else {
                        setError(null);
                        readSkills();
                      }
                    }}
                  >
                    Try again
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
        <div className="dock">
          {scene ? (
            <Composer
              id="practise"
              label={`Reply to ${scene.name}`}
              placeholder={last?.result ? `Carry on with ${scene.name}` : `Reply to ${scene.name}`}
              text={text}
              busy={waiting}
              box={box}
              onText={setText}
              onSend={(said) => void answer(said)}
            />
          ) : null}
          <p className="under">
            Invented people; not therapy.{" "}
            <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">
              Find a helpline
            </a>
          </p>
        </div>
      </section>

      <CoachPanel
        chat={coach}
        asks={asks}
        lastLine={
          scene
            ? {
                name: scene.name,
                text:
                  tries.findLast((item) => item.result)?.result?.answer ??
                  scene.lines.findLast((line) => line.speaker === "patient")?.text ??
                  "",
              }
            : null
        }
        open={coachOpen}
        onOpen={onCoachOpen}
        box={coachBox}
      />
    </>
  );
}

function Attempt({
  item,
  sceneId,
  name,
  person,
  latest,
  busy,
  judgedOnOwn,
  surprise,
  onFeedback,
  onTakeBack,
  onSayInstead,
  onAskCoach,
  coachBusy,
}: {
  item: Try;
  sceneId: string;
  name: string;
  person: ReactNode;
  latest: boolean;
  busy: boolean;
  judgedOnOwn: boolean;
  /** Any skill was asked for, and this is where it's named. */
  surprise: boolean;
  onFeedback: (change: (now: ReplyFeedback | null) => ReplyFeedback | null) => void;
  onTakeBack: () => void;
  onSayInstead: (words: string) => void;
  onAskCoach: (question: string, about: AboutReply) => void;
  coachBusy: boolean;
}) {
  const { idx, text, result: shown, feedback } = item;
  return (
    <>
      {shown ? (
        <Reply
          at={{ sceneId }}
          turnIdx={idx}
          text={text}
          first={name}
          feedback={feedback}
          ended={false}
          hasMoreAfter={!latest}
          canTakeBack
          busy={busy}
          onFeedback={onFeedback}
          onTakeBack={onTakeBack}
          onSayInstead={onSayInstead}
          onAskCoach={onAskCoach}
          coachBusy={coachBusy}
        />
      ) : (
        <div className="you enter">
          <p className="bubble">
            <span className="visually-hidden">You: </span>
            {text}
          </p>
        </div>
      )}
      {latest && !shown ? (
        <div className="typing enter">
          {person}
          <span>
            <i />
            <i />
            <i />
            <span className="visually-hidden">{name} is replying</span>
          </span>
        </div>
      ) : null}
      {shown ? (
        <>
          <div className="pt enter">
            {person}
            <p>
              <span className="visually-hidden">{name}: </span>
              {item.isNew ? <Saying text={shown.answer} /> : <Said text={shown.answer} />}
            </p>
          </div>
          {surprise ? (
            <p className="room-note enter">
              The skill was <b>{shown.skill.name}</b>.
            </p>
          ) : null}
          {shown.band || shown.issue ? (
            <section className="seen judged" aria-label="How it did">
              <IssueLine issue={shown.issue} />
              {shown.band ? (
                <>
                  <p className="judged-band">
                    <b className={`is-${shown.band}`}>{BAND_LABEL[shown.band]}</b>
                  </p>
                  <p>{shown.note}</p>
                  {latest ? <Examples lines={shown.examples} /> : null}
                  {judgedOnOwn ? <p className="seen-own">Judged on your description.</p> : null}
                </>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}
    </>
  );
}
