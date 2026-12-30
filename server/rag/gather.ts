/**
 * What the reviewer and the Coach get from the knowledge base. Retrieval is
 * decided here, in code; the model only sees the passages and cites them by
 * id, and anything it cites that wasn't given is dropped.
 */
import { approachesNamed } from "../domain/approaches.js";
import { bodyInDanger, riskWords } from "../domain/risk.js";
import { documentPassages, type Passage, searchKnowledge } from "./search.js";
import { RISK_GUIDANCE, SAFETY_STANDARD, sourceById, SOURCES } from "./sources.js";

export interface ReviewKnowledge {
  /** Rating-scale anchors and, when risk came up, risk guidance. */
  references: Passage[];
  /** Real counsellor responses to moments like the ones in this session (AnnoMI). */
  examples: Passage[];
}

export interface ReviewMoment {
  /** What the patient said just before a therapist reply. */
  patientText: string;
}

/**
 * Knowledge for a session review. Risk guidance is fetched only when risk was
 * in play (the patient's hidden ideation rose, or they said something about
 * it), so ordinary sessions aren't reviewed as if they were risk sessions.
 */
export async function gatherForReview(input: {
  therapistTexts: string[];
  patientTexts: string[];
  moments: ReviewMoment[];
  riskInPlay: string | null;
}): Promise<ReviewKnowledge> {
  // Each scale on its own, so one tradition's vocabulary doesn't crowd out the other's.
  const scaleIds = SOURCES.filter((source) => source.kind === "scale").map((source) => source.id);
  const [scales, risk, standard, notes, ...exampleSets] = await Promise.all([
    input.therapistTexts.length
      ? Promise.all(
          scaleIds.map((id) =>
            searchKnowledge(input.therapistTexts.join("\n"), { k: 2, documentIds: [id] }),
          ),
        ).then((sets) => sets.flat())
      : Promise.resolve([]),
    input.riskInPlay
      ? searchKnowledge(
          `asking directly about suicidal thoughts, assessing and responding to risk. ${input.riskInPlay}`,
          { k: 3, documentIds: RISK_GUIDANCE },
        )
      : Promise.resolve([]),
    input.riskInPlay ? safetyPassages() : Promise.resolve([]),
    notesOn(input.patientTexts),
    ...input.moments
      .slice(-6)
      .map((moment) => searchKnowledge(moment.patientText, { k: 2, kinds: ["examples"] })),
  ]);
  return {
    references: unique([...standard, ...risk, ...notes, ...scales]),
    examples: unique(exampleSets.flat()),
  };
}

/** What an evaluation of a reply may need: the safety standard only when something said, now or in an earlier session, may be about safety. */
export async function knowledgeForReply(
  said: { speaker: string; text: string }[],
): Promise<{ standard: Passage[]; notes: Passage[] }> {
  const [standard, notes] = await Promise.all([
    said.some(({ speaker, text }) => speaker !== "note" && (riskWords(text) || bodyInDanger(text)))
      ? safetyPassages()
      : [],
    notesOn(said.filter(({ speaker }) => speaker === "patient").map(({ text }) => text)),
  ]);
  return { standard, notes };
}

const rubricIds = (approaches: readonly string[]) =>
  SOURCES.filter(
    (source) => source.approach && approaches.includes(source.approach) && source.kind === "rubric",
  ).map((source) => source.id);

/** The safety standard on its own, for feedback on a session where risk came up and for practice scenes. */
export function safetyPassages(): Promise<Passage[]> {
  return documentPassages([SAFETY_STANDARD]);
}

const inRepo = (...folders: string[]) =>
  SOURCES.filter(({ file }) =>
    folders.some((folder) => file.startsWith(`knowledge/${folder}/`)),
  ).map(({ id }) => id);
const NOTE_IDS = inRepo("notes");

/** Short notes that fit what the client has been saying: intrusive thoughts, drinking, a rupture. */
export async function notesOn(said: string[]): Promise<Passage[]> {
  return said.length
    ? searchKnowledge(said.slice(-6).join("\n"), { k: 3, documentIds: NOTE_IDS })
    : [];
}

/** Couched's own rubrics, notes and safety standard. */
const OWN_IDS = inRepo("approaches", "notes", "safety");
/** What others published: manuals, papers and rating scales. */
const PUBLISHED_IDS = SOURCES.filter(
  ({ id, kind }) => kind !== "examples" && !OWN_IDS.includes(id),
).map(({ id }) => id);

/**
 * Knowledge for one Coach message. Our own short guides and the published
 * manuals are searched apart: they say where general advice would be wrong
 * (reassurance in OCD), and long manuals would push them out.
 */
export async function gatherForCoach(input: {
  message: string;
  lastPatientText: string | null;
}): Promise<Passage[]> {
  const { message, lastPatientText } = input;
  // Asked from an approach's point of view, the Coach needs that approach's whole rubric and what its own sources say.
  const named = approachesNamed(message).slice(0, 2);
  const [rubrics, theirs, own, published, examples] = await Promise.all([
    named.length ? documentPassages(rubricIds(named)) : [],
    Promise.all(
      named.map((approach) =>
        searchKnowledge(message, { k: 3, approach, kinds: ["guidance"], perDocument: 2 }),
      ),
    ),
    searchKnowledge(message, { k: 2, documentIds: OWN_IDS }),
    searchKnowledge(message, { k: 4, documentIds: PUBLISHED_IDS, perDocument: 2 }),
    lastPatientText ? searchKnowledge(lastPatientText, { k: 2, kinds: ["examples"] }) : [],
  ]);
  return unique([...rubrics, ...theirs.flat(), ...own, ...published, ...examples]);
}

/** A passage as the model sees it: id first, so it can cite it. */
export function renderPassage(passage: Passage): string {
  if (passage.kind === "examples") {
    const label =
      typeof passage.meta.label === "string" ? ` (${passage.meta.label.replace(/_/g, " ")})` : "";
    return `[${passage.id}] Real session${label}, ${passage.headingPath}\n${passage.text}`;
  }
  return `[${passage.id}] ${passage.headingPath}\n${passage.text}`;
}

/** Keep only ids that were given, once each. This is the grounding check. */
export function groundedIds(
  ids: readonly (string | null | undefined)[],
  given: readonly { id: string }[],
): string[] {
  const allowed = new Set(given.map((passage) => passage.id));
  return [...new Set(ids.filter((id): id is string => !!id && allowed.has(id)))];
}

function unique(passages: Passage[]): Passage[] {
  const seen = new Set<string>();
  return passages.filter((passage) => !seen.has(passage.id) && seen.add(passage.id));
}

/** The section's own name, without the rating-scale item numbers kept in the rubric's headings. */
export const shortHeading = (headingPath: string) =>
  (headingPath.split(" › ").at(-1) ?? headingPath).replace(
    /\s*\((?:CTRS|CTS-R|CPPS|IFS Adherence Scale|PCEPS|MITI|ACT-FM)[^)]*\)/g,
    "",
  );

export interface Citation {
  title: string;
  heading: string;
  url: string | null;
}

/**
 * Cited passages as the interface shows them: one entry per source (and per
 * video for real-session examples), short title, the places within it.
 * "SAMHSA TIP 50, PDF pp. 14–15, PDF p. 17".
 */
export function citations(
  items: { documentId: string; title: string; headingPath: string; url: string | null }[],
): Citation[] {
  const groups = new Map<string, Citation & { headings: string[] }>();
  for (const item of items) {
    const url = item.url && /^https?:\/\//.test(item.url) ? item.url : null;
    const key = `${item.documentId}|${url ?? ""}`;
    const group = groups.get(key) ?? {
      title: sourceById(item.documentId)?.shortTitle ?? item.title,
      heading: "",
      url,
      headings: [],
    };
    const heading = shortHeading(item.headingPath);
    if (!group.headings.includes(heading)) group.headings.push(heading);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ title, headings, url }) => ({
    title,
    heading: headings.join(", "),
    url,
  }));
}
