/**
 * What happens next in a session: the patient answers, or goes. Each function
 * here works out one step from the room as it is and writes nothing; `store.ts`
 * saves it.
 */
import { comesBack } from "../agents/coming-back.js";
import { type HowItWent, howItWent } from "../agents/how-it-went.js";
import { type Exchange, patientGoodbye, patientReply } from "../agents/patient.js";
import { CLOCK_NOTES, formatClock, KEPT_TALKING, SESSION_MINUTES, tick } from "../domain/clock.js";
import { isCutShort, sentAway } from "../domain/cut-short.js";
import type { EarlierSession } from "../domain/earlier.js";
import { saysGoodbye } from "../domain/goodbye.js";
import { mayNotReturn, walkedOutNote } from "../domain/leaving.js";
import { keptTalking } from "../domain/line-kinds.js";
import { plainRisk, riskTalk, unsettled } from "../domain/risk.js";
import { START } from "../domain/state-rules.js";
import { type Options, PatientError } from "./errors.js";
import {
  firstOf,
  livedUpTo,
  loadEarlier,
  type NewLine,
  nextIdx,
  type Room,
  type Step,
  type TurnRow,
} from "./store.js";
import type { RoomEvent, StepResult } from "./views.js";

export function requireOpen({ session }: Pick<Room, "session">): void {
  if (session.status !== "open")
    throw new PatientError("session-ended", "That session has ended. Start a new one.", 409);
}

/** The therapist says something. Once time is up, or has run over, their goodbye ends it. */
export async function answerTo(room: Room, text: string, options: Options): Promise<Step> {
  const { session, history } = room;
  const asking = session.phase === "closing" && stillAsking(text, history);
  const over = session.minutes >= SESSION_MINUTES && saysGoodbye(text);
  if ((session.phase === "closing" && !asking) || over)
    return leaving(room, text, { sentAway: false }, options);
  return talk(room, text, { asking }, options);
}

/** The therapist ends the session, with or without a last word to them. */
export const endingOf = (room: Room, words: string | null, options: Options): Promise<Step> =>
  leaving(room, words, { sentAway: true }, options);

/** Time is up, and the therapist would rather carry on. The patient isn't told. */
export function carryingOn({ session }: Room): Step {
  if (session.phase !== "closing")
    throw new PatientError("session-open", "Time isn't up, so you can just keep talking.", 409);
  return {
    lines: [{ ...note(KEPT_TALKING), kind: "kept-talking" }],
    session: { phase: "talk" },
  };
}

/** What the page and an assistant are told about a step. */
export function resultOf({ session, history }: Room, step: Step): StepResult {
  const said = step.lines.findIndex((line) => line.speaker === "therapist");
  const minutes = step.session.minutes ?? session.minutes;
  return {
    therapistIdx: said < 0 ? null : nextIdx(history) + said,
    events: step.lines.flatMap(({ speaker, text, nonverbal = null }): RoomEvent[] => {
      if (speaker === "therapist") return [];
      return speaker === "patient"
        ? [{ kind: "patient", text, nonverbal }]
        : [{ kind: "note", text }];
    }),
    phase: step.session.status === "ended" ? "ended" : (step.session.phase ?? session.phase),
    walkedOut: step.session.endedBy === "patient",
    minutes,
    clock: formatClock(minutes),
  };
}

/** The sessions before this one, and what happened in between. */
const before = ({ session, patient }: Room) =>
  Promise.all([
    loadEarlier(session.ownerEmail, patient.id, session.number),
    livedUpTo(session.ownerEmail, patient.id, session.number),
  ]);

/** An ordinary reply, or an answer to a question asked after time was up. */
async function talk(
  room: Room,
  text: string,
  { asking }: { asking: boolean },
  options: Options,
): Promise<Step> {
  const { session, patient, history } = room;
  const { profile, state } = patient;
  const spoken = toExchanges(history);
  const [earlier, lived] = await before(room);
  const { reply } = await patientReply({
    profile,
    history: spoken,
    earlier,
    lived,
    therapistText: text,
    ...options,
  });
  const went = await howItWent({
    profile,
    state,
    said: [...spoken, { speaker: "therapist", text }, { speaker: "patient", text: reply }],
    ...options,
  });

  if (went.left) {
    const lines = [
      therapist(text),
      patientLine(reply, went),
      note(walkedOutNote(firstOf(patient.name))),
    ];
    return {
      lines,
      session: {
        status: "ended",
        endedBy: "patient",
        endedAt: new Date(),
        weeksUntilNext: 1,
        comesBack: await willReturn(
          room,
          lines,
          earlier,
          { walkedOut: true, cutShort: false, trust: went.state.trust },
          options,
        ),
      },
      state: went.state,
    };
  }

  // Nobody is sent home mid-sentence about suicide because the hour is up.
  const said = [
    ...history.map(({ speaker, text: words, meta }) => ({
      speaker,
      text: words,
      ideation: meta?.ideation,
      told: meta?.told,
      agreed: meta?.agreed,
    })),
    { speaker: "therapist" as const, text },
    {
      speaker: "patient" as const,
      text: reply,
      ideation: went.state.ideation,
      told: went.told,
      agreed: went.agreed,
    },
  ];
  const risky = { riskTalk: riskTalk(said), unsettled: unsettled(said) };
  // An answer after time changes nothing, unless it turns out to be about their life: then nobody is leaving yet.
  const { minutes, event } = asking
    ? { minutes: session.minutes, event: risky.riskTalk ? ("running-over" as const) : null }
    : tick(session.minutes, { ...risky, noLimit: keptTalking(history) });
  const closing = event === "time-up" || (asking && !event);
  return {
    lines: [
      therapist(text),
      patientLine(reply, went),
      ...(event ? [{ ...note(CLOCK_NOTES[event]), kind: event }] : []),
    ],
    session: { minutes, phase: closing ? "closing" : "talk" },
    state: went.state,
  };
}

/** The patient goes: after the therapist's goodbye when time is up, or when the therapist ends the session. */
async function leaving(
  room: Room,
  goodbye: string | null,
  /** The therapist ends it, rather than the hour. */
  { sentAway: ended }: { sentAway: boolean },
  options: Options,
): Promise<Step> {
  const { session, patient, history } = room;
  const { profile, state } = patient;
  const first = firstOf(patient.name);
  const cutShort =
    ended && session.phase === "talk" && isCutShort(session.minutes)
      ? Math.max(session.minutes, 1)
      : null;
  const [earlier, lived] = await before(room);
  const said: Exchange[] = [
    ...toExchanges(history),
    ...(goodbye ? [{ speaker: "therapist" as const, text: goodbye }] : []),
  ];
  const { reply, weeks } = await patientGoodbye({
    profile,
    history: said,
    earlier,
    lived,
    endedAfter: cutShort,
    ...options,
  });
  // Last words count like any others: they can put something right, or be the last straw.
  const went = goodbye
    ? await howItWent({
        profile,
        state,
        said: [...said, { speaker: "patient", text: reply }],
        ...options,
      })
    : { state, disclosed: null, told: plainRisk(reply), agreed: null };
  const lines = [
    ...(goodbye ? [therapist(goodbye)] : []),
    ...(cutShort ? [note(sentAway(cutShort, first))] : []),
    ...(goodbye || cutShort
      ? []
      : [note(`You say you'll need to stop there. ${first} gets up to go.`)]),
    patientLine(reply, went),
    note(`${first} leaves.`),
  ];
  return {
    lines,
    session: {
      status: "ended",
      endedBy:
        !keptTalking(history) && (session.phase === "closing" || session.minutes >= SESSION_MINUTES)
          ? "clock"
          : "therapist",
      endedAt: new Date(),
      weeksUntilNext: weeks,
      comesBack: await willReturn(
        room,
        lines,
        earlier,
        { walkedOut: false, cutShort: cutShort !== null, trust: went.state.trust },
        options,
      ),
    },
    state: went.state,
  };
}

/** Whether they come to the next session. Kept with this one, and said to nobody until then. */
async function willReturn(
  { patient, history }: Room,
  /** The last of this session, not written yet. */
  lines: NewLine[],
  earlier: EarlierSession[],
  { trust, ...how }: { walkedOut: boolean; cutShort: boolean; trust: number },
  options: Options,
): Promise<boolean> {
  // They never know they were changed.
  const session = [...history.filter(({ kind }) => kind !== "changed"), ...lines];
  const cameIn = history[0]?.meta?.trust ?? START.trust;
  if (!mayNotReturn({ ...how, trust: { cameIn, now: trust } })) return true;
  return comesBack({ profile: patient.profile, session, earlier, ...options });
}

const note = (text: string): NewLine => ({ speaker: "note", text });
const therapist = (text: string): NewLine => ({ speaker: "therapist", text });

const patientLine = (
  text: string,
  { state, disclosed, told, agreed, felt }: Omit<HowItWent, "felt" | "left"> & { felt?: string },
): NewLine => ({
  speaker: "patient",
  text,
  meta: {
    trust: state.trust,
    distress: state.distress,
    ideation: state.ideation,
    told,
    agreed,
    disclosed: disclosed?.id ?? null,
    ...(felt ? { felt } : {}),
  },
});

const toExchanges = (rows: TurnRow[]): Exchange[] =>
  rows.flatMap(({ speaker, text, nonverbal }) =>
    speaker === "note" ? [] : [{ speaker, text, nonverbal }],
  );

/** After time is up a question still gets an answer, a couple of times. */
const LATE_QUESTIONS = 2;

function stillAsking(text: string, history: TurnRow[]): boolean {
  const since = history.findLastIndex((turn) => turn.kind === "time-up");
  const asked = history.slice(since + 1).filter((turn) => turn.speaker === "therapist").length;
  return /\?["”']?\s*$/.test(text) && !saysGoodbye(text) && asked < LATE_QUESTIONS;
}
