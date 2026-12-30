/**
 * "What could I say?": before replying, a therapist can ask for words. This is
 * The first version's Suggest, its prompt kept as it was: one response from each of
 * five points of view, with why it fits. One line is ours: to use the whole
 * conversation, not only the last message. Don't add rules to it. It reads only
 * the conversation, so nothing the patient hasn't said can come out of it, and
 * nothing is ever said to the patient by it: the therapist picks, changes and
 * sends, or finds their own words.
 */
import { z } from "zod";

import { APPROACHES, FIRST_VIEWS } from "../domain/approaches.js";
import { type EarlierSession, type EarlierTurn, spokenIn } from "../domain/earlier.js";
import { allianceAfter, moodIn, sessionLike } from "../domain/how-far-along.js";
import { unquoted } from "../domain/quotes.js";
import { generate, type GenerateOptions, type Usage } from "../llm/generate.js";

const suggestion = (response: string, rationale: string) =>
  z.object({
    response: z.string().min(1).describe(response),
    rationale: z.string().min(1).describe(rationale),
  });

const Suggested = z.object({
  cbt: suggestion(
    "direct response to patient's message using CBT techniques",
    "why this CBT response fits this patient's cognitive patterns and current message",
  ),
  dbt: suggestion(
    "direct response using DBT validation and skills",
    "why this DBT approach validates their experience and teaches coping",
  ),
  personCentred: suggestion(
    "empathic reflection of what they just shared",
    "how this reflects their immediate experience and promotes exploration",
  ),
  psychodynamic: suggestion(
    "response that explores deeper patterns from their message",
    "how this connects their current expression to unconscious patterns",
  ),
  general: suggestion(
    "response emphasizing safety and client agency",
    "how this promotes healing and acknowledges their resilience",
  ),
});
export type Suggested = z.infer<typeof Suggested>;

/** One thing they could say, and whose way of working it comes from. */
export interface Suggestion {
  /** "safety" is only on ones kept from before 2026-12-25. */
  approach: (typeof FIRST_VIEWS)[number] | "safety";
  name: string;
  say: string;
  why: string;
}

export interface SuggestInput {
  sessionNumber: number;
  /** This session so far; the patient spoke last. */
  turns: EarlierTurn[];
  earlier?: EarlierSession[];
  /** When time is up, what is said is a goodbye. */
  phase: "talk" | "closing";
  engine?: GenerateOptions<Suggested>["engine"];
}

/** All of this session, and of the ones before it as much as makes this many messages. */
const RECENT = 30;

export async function suggestReplies({
  sessionNumber,
  turns,
  earlier = [],
  phase,
  engine,
}: SuggestInput): Promise<{ suggestions: Suggestion[]; usage: Usage }> {
  const said = [...earlier.flatMap((session) => spokenIn(session.turns)), ...spokenIn(turns)];
  const last = said.at(-1);
  if (last?.speaker !== "patient")
    throw new Error("suggestReplies needs the patient to speak last.");

  const { value, usage } = await generate({
    job: "feedback",
    system:
      "You are an expert therapy supervisor providing response suggestions for a therapist responding to their patient's latest message.",
    messages: [
      {
        role: "user",
        text: `SESSION CONTEXT:
Session #${sessionLike(said.length, sessionNumber)} (approximately ${said.length} total exchanges)
Therapeutic relationship stage: ${allianceAfter(said.length)}
Patient's current emotional state: ${moodIn(said)}${phase === "closing" ? "\nTime is up: what the therapist says now is also the goodbye." : ""}

Recent conversation flow:
${said
  .slice(-Math.max(RECENT, spokenIn(turns).length))
  .map((turn) => `${turn.speaker === "patient" ? "Patient" : "Therapist"}: "${words(turn)}"`)
  .join("\n")}

PATIENT'S LATEST MESSAGE (to respond to):
"${words(last)}"

${TASK}`,
      },
    ],
    schema: Suggested,
    resultDescription: "The 5 suggestions",
    temperature: 0.4,
    maxOutputTokens: 1500,
    ...(engine ? { engine } : {}),
  });
  return {
    suggestions: FIRST_VIEWS.map((approach) => ({
      approach,
      name: APPROACHES.find(({ id }) => id === approach)!.name,
      say: unquoted(value[approach].response),
      why: value[approach].rationale,
    })),
    usage,
  };
}

const words = ({ text, nonverbal }: EarlierTurn) => (nonverbal ? `*${nonverbal}* ${text}` : text);

const TASK = `TASK: Provide 5 different therapeutic response suggestions to THIS SPECIFIC MESSAGE from these approaches:

1. **CBT (Cognitive Behavioral)**: Identify thoughts, challenge cognitive distortions, explore thought-feeling-behavior connections
2. **DBT (Dialectical Behavioral)**: Validate emotions, teach distress tolerance, focus on emotion regulation skills
3. **Humanistic/Person-Centered**: Reflect feelings, show unconditional positive regard, facilitate self-exploration
4. **Psychodynamic**: Explore unconscious patterns, examine defense mechanisms, connect to past relationships
5. **General**: Prioritize safety, emphasize client choice, acknowledge resilience and strength

RESPONSE REQUIREMENTS:
- Each response should be 1-2 sentences (realistic therapy length)
- Directly address what the patient just said
- Use the whole conversation: connect to what they said earlier when it matters now. What the therapist has said has been said, so the hellos are over (no "nice to meet you too") and nothing already asked or answered is asked again
- Consider their specific psychological profile and current emotional state
- Account for their defense mechanisms and triggers
- Match the therapeutic relationship stage
- Be something a real therapist would actually say

Make each response feel authentic and specifically tailored to what this patient just expressed.`;
