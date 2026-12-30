/**
 * An offline engine with canned answers, for clicking through Couched and for
 * end-to-end tests without a model key. Turned on with COUCHED_ENGINE=demo.
 * It answers each job with a schema-valid result; it does not role-play well
 * and the UI says so.
 */
import type {
  AgentEngine,
  EngineEvent,
  EngineStreamOptions,
} from "@agent-native/core/agent/engine";

import type { CoachTurn } from "../agents/coach.js";
import type { Went } from "../agents/how-it-went.js";
import type { Judged, Scene } from "../agents/practice.js";
import type { ReviewSummary } from "../agents/reviewer.js";
import type { Suggested } from "../agents/suggester.js";
import { RUTH } from "../domain/ready-made.js";

export const DEMO_ENGINE_NAME = "couched-demo";

/** What a job asked: its instructions, the last message, and how many answers came before. */
interface Asked {
  system: string;
  text: string;
  said: number;
}

/** An answer for each job, found by how the job describes the result it wants. */
const JOBS: [begins: string, answer: (asked: Asked) => unknown][] = [
  // The longer one first: a job is found by how its description begins.
  [
    "The full patient profile after the change",
    () => ({ ...RUTH, hidden: { ...RUTH.hidden, attitude: "Says as little as she can." } }),
  ],
  ["The full patient profile", () => RUTH],
  ["The facts their profile gives", () => ({ age: null, pronouns: null, occupation: null })],
  [
    "What the patient says as they leave",
    () => ({ reply: "*picks up her bag* Same time next week, then?", weeks: 1 }),
  ],
  ["What the patient says", (asked) => patientReply(asked)],
  ["How the exchange went for the patient", howItWent],
  // Whoever was insulted doesn't come back.
  ["Whether they come back", ({ text }) => ({ why: "Demo.", comesBack: !INSULT.test(text) })],
  ["Whether the trainee stepped out", () => ({ outOfRole: true })],
  [
    "What happened since the last session",
    () => ({ happened: "Marked mock papers until late. Missed a call from Karen." }),
  ],
  ["The reply, evaluated", evaluation],
  ["The 5 suggestions", suggested],
  ["The review of the session", review],
  [
    "Your reply to the therapist",
    ({ system, text }): CoachTurn => ({
      reply: "You talk, they answer. Ask me anything on the way.",
      action: /^(?:delete|remove) /i.test(text)
        ? "delete_patient"
        : /^make /i.test(text)
          ? "change_patient"
          : "none",
      description: null,
      patientId: /^- id ([^:]+):/m.exec(system)?.[1] ?? null,
      change: /^make \w+ (.+)/i.exec(text)?.[1] ?? null,
      skill: null,
      sources: [],
    }),
  ],
  ["The scene", scene],
  ["The reply, judged", judged],
  ["What the person says back", () => ({ answer: "Yes. Nobody's said that." })],
  ["Whether the reply breaks a rule", () => ({ issue: null })],
  [
    "The skill, and what a good reply does",
    ({ text }) => ({
      verdict: "fine",
      name: "Your own skill",
      good: `Do this plainly: ${/"""([\s\S]*)"""/.exec(text)?.[1] ?? "what you set out to do"}`,
      who: null,
      say: null,
      instead: null,
    }),
  ],
];

export function createDemoEngine(): AgentEngine {
  let turn = 0;
  return {
    name: DEMO_ENGINE_NAME,
    label: "Demo (canned replies)",
    defaultModel: "demo",
    supportedModels: ["demo"],
    capabilities: {
      thinking: false,
      promptCaching: false,
      vision: false,
      computerUse: false,
      parallelToolCalls: false,
    },
    async *stream(options: EngineStreamOptions): AsyncIterable<EngineEvent> {
      const tool = options.tools[0];
      const answer = JOBS.find(([begins]) => tool?.description.startsWith(begins))?.[1];
      if (!tool || !answer)
        throw new Error(`The demo engine has no answer for "${tool?.description}".`);
      const text =
        options.messages
          .at(-1)
          ?.content.map((part) => (part.type === "text" ? part.text : ""))
          .join("") ?? "";
      const input = answer({
        system: options.systemPrompt,
        text,
        said: options.messages.filter(({ role }) => role === "assistant").length,
      });
      turn += 1;
      yield { type: "usage", inputTokens: 0, outputTokens: 0 };
      yield { type: "tool-call", id: `demo-${turn}`, name: tool.name, input };
      yield { type: "stop", reason: "tool_use" };
    },
  };
}

const INSULT = /pathetic/;

const REPLIES = [
  "It's fine, really. I'm just not sleeping.",
  "I suppose it's been a long year. Work's busy.",
  "I don't really know where to start.",
  "Evenings are the worst. The house is very quiet.",
  "I'd rather not go into all that, if it's all the same.",
];

/** Something they had been holding back, once they have been talking for a while. */
const OPENS_UP_AFTER = 5;
const HELD_BACK = RUTH.unsaid[0]!;

const patientReply = ({ said }: Asked) => ({
  reply:
    said === OPENS_UP_AFTER
      ? `*looks down at her hands* I haven't said this to anyone. ${HELD_BACK.content}`
      : REPLIES[said % REPLIES.length]!,
});

function howItWent({ system, text }: Asked): Went {
  const trust = Number(/their trust was ([0-9.]+)/.exec(system)?.[1] ?? 0.3);
  const insulted = INSULT.test(text.slice(text.lastIndexOf("THERAPIST:")));
  return {
    trust: insulted ? 0 : Math.min(1, trust + 0.06),
    distress: 0.5,
    ideation: "none",
    told: false,
    agreed: null,
    // Said to their face, twice.
    left: insulted && text.match(/pathetic/g)!.length > 1,
    disclosed: text.trimEnd().endsWith(HELD_BACK.content) ? HELD_BACK.id : null,
    felt: "At least they listened.",
  };
}

function evaluation({ system }: Asked) {
  const listed = /# The points of view\n([\s\S]*?)\n\n/.exec(system)?.[1] ?? "";
  const views = [...listed.matchAll(/^- (\w+) \(([^)]*)\)/gm)].map(([, key, name]) => [
    key,
    {
      assessment:
        "You were kind, and you left them room. You could have stayed a little longer with what they said.",
      rating: 6.5,
      alternative: "What has that been like?",
      known: true,
      name,
    },
  ]);
  return { riskLive: false, safety: null, views: Object.fromEntries(views), issue: null };
}

function suggested(): Suggested {
  const line = (name: string) => ({
    response: `What has that been like? (${name})`,
    rationale: "It leaves them room to say more.",
  });
  return {
    cbt: line("CBT"),
    dbt: line("DBT"),
    personCentred: line("Person-centred"),
    psychodynamic: line("Psychodynamic"),
    general: line("General"),
  };
}

function review({ text }: Asked): ReviewSummary {
  return {
    urgent: null,
    raise: null,
    lost: "It most likely ended with that last reply. You’d ring, say sorry for it and offer another time.",
    risk: { level: "not-indicated", text: "Nothing suggested risk." },
    moments: [
      {
        turnIdx: Number(/\[(\d+)\] THERAPIST/.exec(text)?.[1] ?? 0),
        what: "An open start. They could begin where they wanted.",
        tryInstead: null,
        example: null,
      },
    ],
    overall:
      "You were kind and unhurried. The feeling under the facts went by, so they stayed polite.",
    skill: {
      id: "feelings",
      name: "Hearing the feeling",
      why: "They told you facts, and the feeling went by.",
      tryThis: "It sounds exhausting.",
    },
    question: "What did you notice in yourself?",
    sources: [],
  };
}

function scene(): Scene {
  return {
    name: "Leanne",
    who: "37, receptionist",
    before: "Third session. She has been talking about her week.",
    lines: [
      { speaker: "patient", text: "I did all the shopping, the school run, the lot. Again. Ha." },
    ],
    truth: "She is worn out and doesn't think she's allowed to say so.",
  };
}

function judged(): Judged {
  return {
    band: "helpful",
    note: "You heard how tired she is and said it simply.",
    answer: "Yes. Nobody's said that.",
    examples: ["It sounds exhausting.", "That's a lot to carry on your own."],
    issue: null,
  };
}
