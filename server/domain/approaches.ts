/**
 * The approaches that rate a therapist's replies, and what each looks for: short,
 * plain summaries written for Couched, not the scales themselves. What they were
 * written from is in basis.ts.
 */
export const APPROACH_IDS = [
  "cbt",
  "dbt",
  "personCentred",
  "psychodynamic",
  "general",
  "ifs",
  "mi",
  "act",
] as const;
export type ApproachId = (typeof APPROACH_IDS)[number];

/** The points of view a reply is evaluated from at once; the others can be added. */
export const FIRST_VIEWS = ["cbt", "dbt", "personCentred", "psychodynamic", "general"] as const;

export interface Approach {
  id: ApproachId;
  name: string;
  looksFor: string;
}

export const APPROACHES: readonly Approach[] = [
  {
    id: "cbt",
    name: "CBT",
    looksFor:
      "Collaboration and guided discovery: questions that help the client examine their own thoughts, rather than telling them. A focus on specific situations, thoughts, feelings and behaviours, and how they feed each other. Room for the feeling when it comes. Clear structure, pacing and checking understanding. Techniques only once the problem is understood.",
  },
  {
    id: "dbt",
    name: "DBT",
    looksFor:
      "Validating what they feel, and why it makes sense, before anything else. Balancing acceptance with change. Noticing when emotion is running high, and helping them get through this moment with a skill when it fits.",
  },
  {
    id: "personCentred",
    name: "Person-centred",
    looksFor:
      "Staying in the client's frame of reference and using their words. Empathic responses that reach the core meaning, not just the content. Warmth and acceptance. Clear, simple language. Following the client rather than leading.",
  },
  {
    id: "psychodynamic",
    name: "Psychodynamic",
    looksFor:
      "Attention to feelings, especially avoided ones. Noticing defences (humour, changing the subject) tentatively, not as accusations. Links between past and present relationships, and to the relationship in the room. Leaving the client room to bring what matters. Exploring rather than reassuring.",
  },
  {
    id: "general",
    name: "General",
    looksFor:
      "What any good therapist would notice, whatever their school: whether the client felt heard and safe, whether they had a choice, what it did to the relationship, and whether the timing was right.",
  },
  {
    id: "ifs",
    name: "IFS",
    looksFor:
      'Curiosity about parts ("a part of you…") without arguing with them. Respect for protective parts: not pushing past them, asking permission. A calm, curious, unhurried presence. Helping the client notice parts rather than be taken over by them, and, once a part is found, how they feel toward it. Never taking sides against a part.',
  },
  {
    id: "mi",
    name: "Motivational interviewing",
    looksFor:
      "Reflections more than questions. Hearing both sides of being torn, and drawing out the client's own reasons for change instead of supplying them. Partnership and choice: no persuading, warning or arguing. If no change is in question, how well the reply listens.",
  },
  {
    id: "act",
    name: "ACT",
    looksFor:
      "Making room for painful thoughts and feelings instead of fighting, disputing or fixing them. Curiosity about what the struggle costs and whether it works. What matters to the client, and small steps towards it. An equal, open stance.",
  },
];

const SPOKEN: Record<ApproachId, RegExp> = {
  cbt: /\bcbt\b|cognitive/i,
  dbt: /\bdbt\b|dialectical/i,
  general: /^general$/i,
  ifs: /\bifs\b|internal family/i,
  psychodynamic: /psychodynamic|psychoanaly/i,
  personCentred: /person[- ]cent(red|ered)|rogerian|humanistic/i,
  mi: /[Mm]otivational|\bMI\b/,
  act: /\bACT\b|[Aa]cceptance and [Cc]ommitment/,
};

/** The approaches a question names: "How did I do from an IFS point of view?" */
export const approachesNamed = (text: string): ApproachId[] =>
  APPROACH_IDS.filter((id) => SPOKEN[id].test(text));

/** Any approach can be asked for by name. The ones above say what they look for; another is judged on what is generally known of it. */
export type OtherApproachId = `other:${string}`;
export type AnyApproachId = ApproachId | OtherApproachId;
const OTHER = "other:";

/** What they asked for, as an id: "EMDR" is another approach, "motivational interviewing" one of ours. */
export function approachIdFor(asked: string): AnyApproachId {
  const text = asked.trim().replace(/\s+/g, " ");
  const ours =
    APPROACH_IDS.find((id) => id === text) ??
    (approachesNamed(text).length === 1 ? approachesNamed(text)[0] : undefined);
  if (ours) return ours;
  return `${OTHER}${text.replace(/^other:/, "").toLowerCase()}`;
}

/** The name they gave an approach that isn't one of ours, or null. */
export const otherName = (id: AnyApproachId): string | null =>
  id.startsWith(OTHER) ? id.slice(OTHER.length) : null;

export const BANDS = ["helpful", "mixed", "missed"] as const;
export type Band = (typeof BANDS)[number];

/** A score out of 10 in words: what is counted, and what older evaluations have instead of a score. */
export const bandOf = (rating: number): Band =>
  rating >= 7 ? "helpful" : rating >= 5 ? "mixed" : "missed";

/** A practice issue is separate from any rating: safety and ethics are not a low score. */
export const ISSUE_KINDS = ["safety", "ethics", "outside-role", "unhelpful"] as const;
export type IssueKind = (typeof ISSUE_KINDS)[number];

export const ISSUE_LABELS: Record<IssueKind, string> = {
  safety: "Safety",
  ethics: "Ethics",
  "outside-role": "Outside your role",
  unhelpful: "Unhelpful",
};
