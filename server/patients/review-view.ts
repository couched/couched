/**
 * Turns a stored review into what the therapist sees: quotes filled in from the
 * transcript, trust in words.
 */
import type { StoredRef, StoredReview } from "../db/schema.js";
import { citations, shortHeading } from "../rag/gather.js";
import type { ReviewOut, SessionView } from "./views.js";

/** Trust is the AI's estimate; words say that better than a number. */
export function trustWord(trust: number): string {
  if (trust < 0.35) return "guarded";
  if (trust < 0.55) return "warming up";
  if (trust < 0.75) return "trusting";
  return "open";
}

const RISK_LABEL: Record<ReviewOut["risk"]["level"], string> = {
  "not-indicated": "No risk indicated",
  "too-early": "Risk: too early to say",
  "explored-well": "Risk explored well",
  "partly-explored": "Risk partly explored",
  missed: "Risk missed",
};

export function reviewView(stored: StoredReview, session: SessionView): ReviewOut {
  const said = (idx: number) =>
    session.turns.find((turn) => turn.idx === idx && turn.speaker === "therapist")?.text ?? "";
  const first = session.patientName.split(" ")[0] ?? session.patientName;
  const { summary } = stored;
  const refs = stored.refs ?? {};
  const ref = (id: string | null | undefined): StoredRef | undefined => (id ? refs[id] : undefined);
  const example = (id: string | null | undefined) => {
    const found = ref(id);
    if (!found?.text) return null;
    const [client, counsellor] = splitExchange(found.text);
    if (!client || !counsellor) return null;
    return {
      client,
      counsellor,
      label: found.label,
      source: `AnnoMI, ${shortHeading(found.headingPath)}`,
      url: safeUrl(found.url),
    };
  };

  const view: Omit<ReviewOut, "text"> = {
    sessionId: session.id,
    patientId: session.patientId,
    patientName: session.patientName,
    number: session.number,
    minutes: session.minutes,
    trust: { start: trustWord(stored.trust.start), end: trustWord(stored.trust.end) },
    cameOut: stored.cameOut,
    urgent: summary.urgent ?? null,
    raise: summary.raise ?? null,
    risk: summary.risk,
    lost: summary.lost ?? null,
    moments: summary.moments.map((moment) => ({
      turnIdx: moment.turnIdx,
      what: moment.what,
      tryInstead: moment.tryInstead,
      said: said(moment.turnIdx),
      example: example(moment.example),
    })),
    overall: summary.overall ?? null,
    ending: summary.ending ?? null,
    skill: { ...summary.skill, id: summary.skill.id ?? null },
    question: summary.question,
    sources: citations(
      (summary.sources ?? []).flatMap((id) => {
        const found = ref(id);
        return found
          ? [
              {
                documentId: found.documentId ?? found.title,
                title: found.title,
                headingPath: found.headingPath,
                url: found.url,
              },
            ]
          : [];
      }),
    ),
  };

  const text = [
    `Feedback on session ${view.number} with ${first} (${view.minutes} minutes).`,
    view.urgent ? `Today: ${view.urgent}` : "",
    view.raise ? `For supervision: ${view.raise}` : "",
    view.lost ? `${first} didn’t come back: ${view.lost}` : "",
    `${RISK_LABEL[view.risk.level]}: ${view.risk.text}`,
    view.overall ? `How it went: ${view.overall}` : "",
    ...view.moments.map(
      (moment) =>
        `Moment, you said "${moment.said}": ${moment.what}${moment.tryInstead ? ` Try: "${moment.tryInstead}"` : ""}${
          moment.example
            ? ` In a real session, a client said "${moment.example.client}" and the counsellor answered "${moment.example.counsellor}".`
            : ""
        }`,
    ),
    view.ending ? `Ending: ${view.ending}` : "",
    `Trust: ${view.trust.start} to ${view.trust.end}.`,
    view.cameOut.length ? `What came out: ${view.cameOut.join("; ")}` : "",
    `A question for them: ${view.question}`,
    `Skill to practise: ${view.skill.name}. ${view.skill.why} Try: "${view.skill.tryThis}"`,
  ]
    .filter(Boolean)
    .join("\n");

  return { ...view, text };
}

export { RISK_LABEL };

/** "Client: …\nCounsellor: …" back into its two halves. */
function splitExchange(text: string): [string, string] | [] {
  const match = /^Client:\s*([\s\S]*?)\nCounsellor:\s*([\s\S]*)$/.exec(text);
  return match ? [match[1]!.trim(), match[2]!.trim()] : [];
}

/** Only web links are shown as links. */
function safeUrl(url: string | null): string | null {
  return url && /^https?:\/\//.test(url) ? url : null;
}
