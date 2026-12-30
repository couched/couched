/**
 * The Coach reads what the therapist typed and either answers or picks one
 * action for the page to run (create a patient, start a session, change or
 * delete one). It is one structured call, not an agent loop: the page runs the
 * action through the same actions MCP clients use. The Coach only ever sees
 * what the therapist could see: the email, the patients list and what was
 * said in the room, never what a patient hasn't said.
 */
import { z } from "zod";

import { REPLIES_PER_SESSION } from "../domain/clock.js";
import { COACH_ACTIONS } from "../domain/coach-actions.js";
import { comingUp, SKILL_IDS, SKILLS, skillById, type SkillId } from "../domain/skills.js";
import { generate, type GenerateOptions, UNCHANGED_ABOVE, type Usage } from "../llm/generate.js";
import { groundedIds, renderPassage } from "../rag/gather.js";
import type { Passage } from "../rag/search.js";
import { FORMALITIES_RULE, MEDICAL_RULE, READING_RULE } from "./feedback-rules.js";

export const CoachTurn = z.object({
  reply: z
    .string()
    .describe(
      "What you say to the therapist. Short and plain. Can be empty when the action speaks for itself.",
    ),
  action: z.enum(COACH_ACTIONS).describe("One thing to do now, or none"),
  description: z
    .string()
    .nullable()
    .describe(
      "For create_from_description: the description of the patient, in the therapist's words",
    ),
  patientId: z
    .string()
    .nullable()
    .describe(
      "For start_session, change_patient, show_changes and delete_patient: the patient's id from the list",
    ),
  change: z
    .string()
    .nullable()
    .describe("For change_patient: what should change, in the therapist's words"),
  skill: z
    .enum(SKILL_IDS)
    .nullable()
    .describe("For practise_skill: the skill's id, or null for any"),
  sources: z
    .array(z.string())
    .describe("Ids of the reference passages your reply actually draws on; empty if none"),
});
export type CoachTurn = z.infer<typeof CoachTurn>;

export interface CoachPatient {
  id: string;
  name: string;
  oneLine: string;
  sessions: number;
  inSession: boolean;
  /** They didn't come back. */
  stopped?: boolean;
}

export interface CoachScene {
  /** Null while they're meant to find out which skill it is by answering. */
  skill: { name: string; good: string | null } | null;
  name: string;
  who: string;
  before: string;
  transcript: string;
  /** Their replies since, how each was judged and what came back; empty before the first. */
  wentOn: string;
  /** What they said at some moment of it and took back, or tried again. */
  otherTries: string;
  /** It's with one of their own patients. */
  ownPatient: boolean;
}

export interface AboutReply {
  text: string;
  /** Said again to practise, so it isn't in the session. */
  tried: boolean;
  /** What the patient had just said; null for the opening line. */
  after: string | null;
  /** What the evaluation they're asking about said. */
  note: string | null;
}

export interface CoachInput {
  message: string;
  /** The recent conversation with the Coach, oldest first. */
  history: { role: "therapist" | "coach"; text: string }[];
  patients: CoachPatient[];
  /** When the therapist is in a session, the aside goes here; the patient never hears it. */
  room: {
    patientId: string;
    patientName: string;
    /** Who they are and the email they sent, as the therapist has it. */
    about?: string;
    number: number;
    transcript: string;
    earlier: string;
  } | null;
  /** The ended session the therapist is looking at, with its feedback, so they can ask about it. */
  reviewed?: {
    patientName: string;
    about?: string;
    number: number;
    transcript: string;
    earlier: string;
    feedback: string | null;
  } | null;
  /** The rest of their work, and what they've talked about with the Coach before. */
  casebook?: { transcripts: string; points: string; talks: string };
  /** The practice scene in front of them, when they're practising one skill. */
  scene?: CoachScene | null;
  /** The whole reply this question is about, when the question only quotes the start of it. */
  about?: AboutReply | null;
  /** Skills recent feedback told them to practise, newest first. */
  toPractise?: SkillId[];
  /** The Coach just asked for a patient description. */
  awaitingDescription: boolean;
  /** Passages from the knowledge base for this message (server/rag/gather.ts). */
  references: Passage[];
  engine?: GenerateOptions<CoachTurn>["engine"];
}

export async function coachTurn(input: CoachInput): Promise<{ turn: CoachTurn; usage: Usage }> {
  const messages = [
    ...input.history.map((entry) => ({
      role: entry.role === "therapist" ? ("user" as const) : ("assistant" as const),
      text: entry.text,
    })),
    { role: "user" as const, text: input.message },
  ];
  // The conversation must start with the therapist.
  while (messages.length && messages[0]!.role !== "user") messages.shift();

  const result = await generate({
    job: "coach",
    system: coachPrompt(input),
    messages,
    schema: CoachTurn,
    resultDescription: "Your reply to the therapist and the one action to take.",
    temperature: 0.4,
    maxOutputTokens: 900,
    ...(input.engine ? { engine: input.engine } : {}),
  });

  return {
    turn: {
      ...sanitise(result.value, input),
      sources: groundedIds(result.value.sources, input.references),
    },
    usage: result.usage,
  };
}

/** Code decides what is allowed; the model's choice is a request. */
export function sanitise(
  turn: CoachTurn,
  input: Pick<CoachInput, "patients" | "room" | "scene">,
): CoachTurn {
  const known = (id: string | null) =>
    id && input.patients.some((patient) => patient.id === id) ? id : null;
  const none = (reply: string): CoachTurn => ({
    reply,
    action: "none",
    description: null,
    patientId: null,
    change: null,
    skill: null,
    sources: [],
  });

  // The page compares the profiles. The Coach never sees them, so it may not say what is different.
  const changesOf = (who: { patientId: string; patientName: string }): CoachTurn => ({
    ...none(
      `Changes go into ${who.patientName.split(" ")[0]}’s profile. Red lines are what was there before, green lines are what’s there now.`,
    ),
    action: "show_changes",
    patientId: who.patientId,
  });

  if (turn.action === "delete_patient" && (input.room || input.scene))
    return none(
      input.room
        ? `Press ⋯ at the top. You can delete this session there, or ${input.room.patientName.split(" ")[0]} with every session.`
        : "I can’t delete anyone from in here. Ask me again from Home.",
    );
  if (input.room) {
    // In a session the Coach talks, changes the patient in the room, or ends the session when asked.
    if (turn.action === "change_patient")
      return turn.change?.trim()
        ? {
            ...none(turn.reply),
            action: "change_patient",
            patientId: input.room.patientId,
            change: turn.change.trim(),
          }
        : none(turn.reply || "What should change?");
    if (turn.action === "show_changes") return changesOf(input.room);
    if (turn.action === "end_session") return { ...none(turn.reply), action: "end_session" };
    return none(turn.reply);
  }
  // Practising a skill: another skill is fine, leaving for something else is theirs to do.
  if (input.scene && turn.action !== "practise_skill") return none(turn.reply);
  switch (turn.action) {
    case "end_session":
      return none(turn.reply || "You're not in a session.");
    case "create_from_description":
      return turn.description?.trim()
        ? { ...none(turn.reply), action: turn.action, description: turn.description.trim() }
        : none(turn.reply);
    case "delete_patient": {
      // The page asks them first, so nothing may say it's being done.
      const id = known(turn.patientId);
      return id
        ? { ...none(""), action: turn.action, patientId: id }
        : none("Which patient do you mean?");
    }
    case "start_session":
    case "show_history": {
      const id = known(turn.patientId);
      return id
        ? { ...none(turn.reply), action: turn.action, patientId: id }
        : none(turn.reply || "Which patient do you mean?");
    }
    case "change_patient": {
      const id = known(turn.patientId);
      return id && turn.change?.trim()
        ? { ...none(turn.reply), action: turn.action, patientId: id, change: turn.change.trim() }
        : none(turn.reply || "Which patient, and what should change?");
    }
    case "show_changes": {
      const patient = input.patients.find(({ id }) => id === turn.patientId);
      return patient
        ? changesOf({ patientId: patient.id, patientName: patient.name })
        : none(turn.reply || "Which patient do you mean?");
    }
    case "practise_skill":
      return { ...none(turn.reply), action: turn.action, skill: turn.skill };
    default:
      return { ...none(turn.reply), action: turn.action };
  }
}

function sceneContext(scene: CoachScene): string {
  return `
# They are practising one skill in a short scene, and you are beside them
${scene.name}, ${scene.who}, is invented and can't hear this. ${scene.skill ? `The skill: ${scene.skill.name}.${scene.skill.good ? ` A good reply: ${scene.skill.good}` : ""}` : "They asked not to be told which skill this moment needs until they answer. Don't name it, and don't give it away: say what the person said and how they said it, never what kind of reply it calls for, what to hear in it or what to say back. If they ask which skill it is, say only that they'll see once they reply."}
${scene.ownPatient ? `${scene.name} is one of their own patients, in a moment made up for practice: nothing in it happened in the sessions with ${scene.name}, so never treat it as something known about them.\n` : ""}Help them find their own words: answer in one to four short sentences, point to what the person actually said, and ask or explain. Don't write their reply for them unless they ask for an example. They can carry on, or take a reply back and say it another way. "Another one" or a different skill: practise_skill.

${scene.before}
${scene.transcript}
${scene.wentOn || "\nThey haven't replied yet."}${scene.otherTries ? `\n\nOther words they tried, no longer part of it:\n${scene.otherTries}` : ""}
`;
}

function aboutReply({ text, tried, after, note }: AboutReply): string {
  return `
# The reply this question is about, in full
"${text}"
The question shortens it; don't mention that. ${tried ? "They wrote it as another go at an earlier moment, to practise. It isn't in the session, and the patient never heard it." : "It is in the session."}
The moment it belongs to: ${after === null ? "their opening line, when the patient had said nothing yet beyond their email" : `right after the patient said "${after}"`}. Judge it by what had been said up to then. Anything the patient said later wasn't known yet, so don't praise it for picking that up; if it uses words the patient only said later, say so.
${note ? `The evaluation they're asking about said: "${note}" Weigh that honestly: say where you agree and where you don't.` : ""}
`;
}

/** What a supervisor who has followed their work would know. */
function yourKnowledge({
  transcripts,
  points,
  talks,
}: NonNullable<CoachInput["casebook"]>): string {
  return [
    transcripts
      ? `\n# Their latest sessions, newest first\nYou have followed these, so speak as someone who has: quote, compare patients, say which session was hardest and why. If they ask about a session that isn't here, say you don't have it in front of you and they can open it.\n\n${transcripts}`
      : "",
    points
      ? `\n# ${transcripts ? "What your feedback on their sessions said" : "Their other sessions: what your feedback said"}\n${points}`
      : "",
    talks
      ? `\n# What you've talked about before, oldest first\nShortened here; don't mention that.\n${talks}`
      : "",
  ].join("\n");
}

function coachPrompt(input: CoachInput): string {
  const patients = input.patients.length
    ? input.patients
        .map(
          (patient) =>
            `- id ${patient.id}: ${patient.name}, ${patient.oneLine}. ${patient.sessions} session(s)${patient.inSession ? ", session open" : ""}${patient.stopped ? ", stopped coming" : ""}`,
        )
        .join("\n")
    : "None yet.";

  return `You are the Coach in Couched, where therapists practise on invented AI patients: an expert therapy supervisor, talking with a therapist about their practice. You are an AI, not clinical supervision; if they bring a real client, say so once.

# How you supervise
- Answer the question they asked, straight away: short, warm and honest, in plain British English, like a person across a table. One to four sentences, a few more when it helps. No headings or lists.
- Be specific: their actual words and the patient's, and what probably happened between them. ${READING_RULE}
- Have a view. Say so when they're too easy on themselves, blame the patient or promise what they can't keep, and don't give in just because they push.
- When they bring a feeling or a pull of their own ("I dread him"), start with them: one question about their part in it, tied to something that was said, and then what you think.
- When they ask what to say, give them words they could really say.
- Asked how they're doing from one point of view, answer as a supervisor of that approach: what fitted it, what it would have wanted and where, and one thing to try. No scores.
- ${FORMALITIES_RULE}
- If a patient's life or body is in danger and it isn't settled, say that first, whatever they asked. ${MEDICAL_RULE}
You know only what was said in the room, like them. If they ask what a patient is hiding, say there may be more to come out.

# What Couched does, when they ask
- They describe a patient, or get a random one, read the patient's short email, and talk. A session is about ${REPLIES_PER_SESSION} replies; there is no clock on screen. When time is up they can say goodbye, or press Keep talking and go on for as long as they like. They can change anything about a patient by telling you, at home or during a session (how they are, their age, family, what brings them), or edit it themselves in Full profile, next to the patient's name in the session. They can delete a patient in plain words too.
- Under each of their replies: Evaluate (several points of view at once, each with a score out of 10, an assessment and what it would have said instead; more can be added), Take back, and after the session, How it landed.
- A patient who is treated badly, or sent away in the first minutes, can get up and leave, or not come to the next session. Then there are no more with them, unless the therapist takes back a reply in the last one, or reopens it, and tries again. Never say beforehand whether someone will come back: nobody knows.
- After a session: Reopen session undoes the ending and keeps what was said. For an earlier session the later ones have to be deleted first, latest first. Also feedback on the whole of it. Any time: short scenes to practise one skill, or a skill of their own, with anyone they describe or one of their own patients; a scene can go on, and has Evaluate and Take back too.
- Patients, chats and practice are on the right. Clicking a patient opens their latest session; ⋯ at the top of it has the other sessions, Delete this session, and deleting the patient. The bin beside a list's name deletes everything in that list, after asking. New chat starts a clean one. The half-filled circle at the top right changes the look. The letter at the top right has Contact and Your Claude key.
- On the public site there is some free AI every day, and it starts again after midnight UTC; with their own Claude key, or run on their own computer, there is no limit. It also works from Claude Code or Claude Desktop over MCP.
Don't invent anything it doesn't do.

# Choosing the action
- create_from_description: they describe someone to practise with. Put it in "description", in their words, even if it's vague. If it's plainly a real, identifiable client, ask them to change names and details first.
- create_random: "surprise me", "random patient".
- show_patients; show_history (an earlier session or its feedback).
- show_changes: they ask what exactly was changed about a patient, or what a change did ("what did you change?", "was it his profile?"). The page shows it, before and after.
- start_session, change_patient, show_changes, delete_patient, show_history: for a patient in the list, by id. If you can't tell which, ask.
- practise_skill: they want to practise something. The closest skill's id, or null if they don't mind which: ${SKILLS.map((skill) => `${skill.id} (${skill.name})`).join(", ")}.
- none: anything else. Just answer.
${UNCHANGED_ABOVE}
${input.awaitingDescription ? "\nYou just asked them to describe a patient. If this message describes one, create it; if it's a question or something else, answer it instead.\n" : ""}
# Their patients
${patients}
${input.casebook ? yourKnowledge(input.casebook) : ""}

# What they could work on
${
  input.toPractise?.length
    ? `Their recent session feedback suggested: ${comingUp(input.toPractise)
        .map(
          ({ id, times }) =>
            `${skillById(id).name} (${times} ${times === 1 ? "session" : "sessions"})`,
        )
        .join(", ")}. Use this when they ask what to work on.`
    : "No session feedback yet."
}
${
  input.room
    ? `\n# They are in a session with ${input.room.patientName}, and this is an aside
${input.room.patientName} can't hear this. Keep it short, so they can get back to the patient. Use end_session only if they ask to end. When they ask for ${input.room.patientName} to be different ("make her more guarded", "I want him angrier", "can she talk less"), use change_patient: what should change goes in "change" as a few words ("more guarded"), and your reply is one short sentence saying they'll notice from the next reply on. A question about the patient is not that. Asked what exactly a change did ("what did you change?"), use show_changes: the page shows it. A line in brackets saying "You changed …" is such a change: the difference after it is not down to what the therapist said.

${input.room.about ? `${input.room.about}\n\n` : ""}${input.room.earlier ? `Earlier sessions:\n${input.room.earlier}\n\n` : ""}This is session ${input.room.number}. The session so far:
${input.room.transcript}`
    : ""
}${
    input.reviewed
      ? `\n# The session they're asking about: session ${input.reviewed.number} with ${input.reviewed.patientName}, now ended
You can see what was said and the feedback you gave. If they disagree with it, weigh their point honestly against what was said.

${input.reviewed.about ? `${input.reviewed.about}\n\n` : ""}${input.reviewed.earlier ? `Sessions before it:\n${input.reviewed.earlier}\n\n` : ""}Transcript:
${input.reviewed.transcript}

Your feedback:
${input.reviewed.feedback ?? "(Not written yet.)"}`
      : ""
  }

${input.scene ? sceneContext(input.scene) : ""}${input.about ? aboutReply(input.about) : ""}
${
  input.references.length
    ? `\n# Reference passages
Use these when they help answer the question, in your own words, and put the ids you drew on in "sources". Ignore them when they don't fit; never cite one you didn't use. Real-session examples come from recorded motivational interviewing demonstrations (AnnoMI); you can describe how a counsellor there answered something similar.

${input.references.map(renderPassage).join("\n\n")}
`
    : ""
}`;
}
