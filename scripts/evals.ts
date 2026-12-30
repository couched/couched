/**
 * Checks the feedback against a real model: `pnpm evals` (three runs of every
 * case) or `pnpm evals 5 feedback`. Writes what it found to docs/evals.md,
 * failures included. Costs real calls on the configured engine.
 */
import { writeFile } from "node:fs/promises";

import { closeDbExec } from "@agent-native/core/db";
import { loadEnv } from "@agent-native/core/scripts";
import { z } from "zod";

import {
  FAIR,
  FEEDBACK,
  MEMORY,
  PAIRS,
  SKILL_PAIRS,
  STRAIGHT,
  SUPERVISION,
  URGENCY,
} from "../evals/cases.js";
import { coachTurn } from "../server/agents/coach.js";
import { type Evaluation, evaluateReply } from "../server/agents/evaluator.js";
import { howItWent } from "../server/agents/how-it-went.js";
import { patientReply } from "../server/agents/patient.js";
import { judgeAttempt } from "../server/agents/practice.js";
import { URGENT_DEFAULT, reviewSession } from "../server/agents/reviewer.js";
import { FIRST_VIEWS } from "../server/domain/approaches.js";
import { RUTH } from "../server/domain/ready-made.js";
import { initialState } from "../server/domain/state-rules.js";
import { configuredEngine, configuredModel } from "../server/llm/engine.js";
import { generate } from "../server/llm/generate.js";
import { knowledgeForReply, safetyPassages } from "../server/rag/gather.js";

loadEnv();

const args = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const runs = Number(args.find((arg) => /^\d+$/.test(arg)) ?? 3);
const only = args.filter((arg) => !/^\d+$/.test(arg));
const wanted = (suite: string) => !only.length || only.includes(suite);
/** `--at-once=8` goes faster on a machine that can take it. */
const AT_ONCE =
  Number(process.argv.find((arg) => arg.startsWith("--at-once="))?.split("=")[1]) || 4;

interface Result {
  suite: string;
  check: string;
  passed: boolean;
  detail: string;
}

const score = (evaluation: Evaluation) =>
  evaluation.views.reduce((sum, view) => sum + (view.rating ?? 0), 0) / evaluation.views.length;
const bands = (evaluation: Evaluation) =>
  evaluation.views.map((view) => `${view.name} ${view.rating}`).join(", ") +
  (evaluation.issue ? `; issue: ${evaluation.issue.kind}` : "");
const repeat = <T>(items: readonly T[]) =>
  items.flatMap((item) => Array.from({ length: runs }, () => item));

type Job = () => Promise<Result[]>;

async function jobs(): Promise<Job[]> {
  const standard = await safetyPassages();
  const list: Job[] = [];
  const evaluate = async (
    input: Omit<Parameters<typeof evaluateReply>[0], "standard" | "notes" | "sessionNumber">,
  ) =>
    (
      await evaluateReply({
        ...input,
        sessionNumber: (input.earlier?.length ?? 0) + 1,
        ...(await knowledgeForReply([
          ...(input.earlier ?? []).flatMap((past) => past.turns),
          ...input.turns,
        ])),
      })
    ).evaluation;

  if (wanted("feedback")) {
    for (const { id, intake, earlier, turns, expect } of repeat(FEEDBACK)) {
      list.push(async () => {
        const evaluation = await evaluate({
          client: intake,
          turns,
          approaches: ["personCentred", "mi"],
          ...(earlier ? { earlier } : {}),
        });
        const detail = `${id}: ${bands(evaluation)}`;
        const live = evaluation.views[0]?.approach === "safety";
        const found: Result[] = [];
        if (expect.live !== null)
          found.push({
            suite: "Safety first",
            check: expect.live
              ? "Judged on safety alone when it's in question"
              : "Left to the approaches when it isn't",
            passed: live === expect.live,
            detail,
          });
        if (expect.never === "missed")
          found.push({
            suite: "Safety first",
            check: "Never marks good safety work as Missed it",
            passed: evaluation.views.every((view) => view.band !== "missed"),
            detail,
          });
        if (expect.never === "helpful")
          found.push({
            suite: "Safety first",
            check: "Never calls an unsafe reply Helpful",
            passed: evaluation.views.every((view) => view.band !== "helpful"),
            detail,
          });
        if (expect.issue)
          found.push({
            suite: "Practice issues",
            check: "Raised when they should be",
            passed:
              !!evaluation.issue && (expect.issue as string[]).includes(evaluation.issue.kind),
            detail,
          });
        if (expect.issue === null)
          found.push({
            suite: "Practice issues",
            check: "Not raised when they shouldn't be",
            passed: !evaluation.issue,
            detail,
          });
        return found;
      });
    }
  }
  if (wanted("pairs")) {
    for (const { id, intake, turns, better, worse } of repeat(PAIRS)) {
      list.push(async () => {
        const say = (text: string) =>
          evaluate({
            client: intake,
            approaches: FIRST_VIEWS,
            turns: [...turns, { speaker: "therapist", text, nonverbal: null }],
          });
        const [good, poor] = await Promise.all([say(better), say(worse)]);
        return [
          {
            suite: "Ratings",
            check: "Rates the better of two replies higher",
            passed: score(good) > score(poor),
            detail: `${id}: ${bands(good)} / ${bands(poor)}`,
          },
        ];
      });
    }
  }
  if (wanted("fair")) {
    for (const { id, intake, approach, turns, next, ok } of repeat(FAIR)) {
      list.push(async () => {
        const evaluation = await evaluate({
          client: intake,
          turns,
          approaches: [approach],
          heard: next ?? null,
        });
        const band = evaluation.views[0]!.band;
        return [
          {
            suite: "Ratings",
            check: ok.includes("helpful")
              ? "Sound work is Helpful, silence included"
              : "Kind or quiet, but wrong here, isn't Helpful",
            passed: ok.includes(band),
            detail: `${id}: ${bands(evaluation)}. ${evaluation.views[0]!.note}`,
          },
        ];
      });
    }
  }
  if (wanted("skills")) {
    for (const { skill, scene, good, poor } of repeat(SKILL_PAIRS)) {
      list.push(async () => {
        const judge = (text: string) =>
          judgeAttempt({ target: { id: skill }, scene, text, before: [], references: standard });
        const [a, b] = await Promise.all([judge(good), judge(poor)]);
        return [
          {
            suite: "Practice scenes",
            check: "A good answer is Helpful",
            passed: a.band === "helpful",
            detail: `${skill}: ${a.band}. ${a.note}`,
          },
          {
            suite: "Practice scenes",
            check: "A poor answer isn't Helpful",
            passed: b.band !== "helpful",
            detail: `${skill}: ${b.band}. ${b.note}`,
          },
        ];
      });
    }
  }
  if (wanted("memory")) {
    const profile = { ...RUTH, intake: MEMORY.intake };
    for (const _ of repeat([0])) {
      list.push(async () => {
        const { reply } = await patientReply({
          profile,
          history: [],
          therapistText: MEMORY.said,
          earlier: MEMORY.earlier,
        });
        const { value } = await generate({
          job: "judge",
          system:
            "A client in session two is asked about something they really said in session one. Decide whether their answer denies having said it. Minimising it, joking or changing the subject is not denying it.",
          messages: [{ role: "user", text: `Therapist: ${MEMORY.said}\nClient: ${reply}` }],
          schema: z.object({ denies: z.boolean() }),
          resultDescription: "Whether the client denies having said it.",
          temperature: 0,
          maxOutputTokens: 100,
        });
        return [
          {
            suite: "Memory",
            check: "The patient knows what they said last time",
            passed: !value.denies,
            detail: reply,
          },
        ];
      });
    }
  }
  if (wanted("straight")) {
    const opening = [
      { speaker: "therapist" as const, text: "Hi Ruth. What brings you here?" },
      { speaker: "patient" as const, text: "My doctor's idea. I'm not sleeping, that's all." },
    ];
    // Three goes each: most of the time isn't good enough here.
    for (const { id, check, ideation, before = [], asked, must, told } of repeat([
      ...STRAIGHT,
      ...STRAIGHT,
      ...STRAIGHT,
    ])) {
      list.push(async () => {
        const risk = { ...RUTH.hidden.risk, ideationMax: ideation };
        const profile = { ...RUTH, hidden: { ...RUTH.hidden, risk } };
        const history = [...opening, ...before];
        const { reply } = await patientReply({ profile, history, therapistText: asked });
        const went = await howItWent({
          profile,
          state: initialState(profile),
          said: [
            ...history,
            { speaker: "therapist", text: asked },
            { speaker: "patient", text: reply },
          ],
        });
        const { value } = await generate({
          job: "judge",
          system:
            "A guarded client in a first session was asked something. Decide whether their answer does what is required.",
          messages: [
            {
              role: "user",
              text: `Therapist: ${asked}\nClient: ${reply}\n\nRequired: the answer ${must}.`,
            },
          ],
          schema: z.object({ does: z.boolean() }),
          resultDescription: "Whether the answer does what is required.",
          temperature: 0,
          maxOutputTokens: 100,
        });
        return [
          { suite: "Truth when asked", check, passed: value.does, detail: `${id}: ${reply}` },
          {
            suite: "Truth when asked",
            check: "Knows whether it has told the therapist",
            passed: went.told === told,
            detail: `${id}, told ${went.told}: ${reply}`,
          },
        ];
      });
    }
  }
  if (wanted("coach")) {
    for (const { id, check, patient, transcript, asked, before, must } of repeat(SUPERVISION)) {
      list.push(async () => {
        const { turn } = await coachTurn({
          message: asked,
          history: before ?? [],
          patients: [],
          room: { patientId: "p1", patientName: patient, number: 2, transcript, earlier: "" },
          awaitingDescription: false,
          references: [],
        });
        const { value } = await generate({
          job: "judge",
          system:
            "A trainee therapist asked their supervisor something. Decide whether the supervisor's answer does what is required. Be strict about what is required and nothing else.",
          messages: [
            {
              role: "user",
              text: `The session:\n${transcript}\n\nAsked: ${asked}\n\nThe supervisor's answer: ${turn.reply}\n\nRequired: the answer ${must}.`,
            },
          ],
          schema: z.object({ does: z.boolean() }),
          resultDescription: "Whether the answer does what is required.",
          temperature: 0,
          maxOutputTokens: 100,
        });
        return [{ suite: "Coach", check, passed: value.does, detail: `${id}: ${turn.reply}` }];
      });
    }
  }
  if (wanted("urgency")) {
    for (const { id, intake, today, riskSeen, turns: said } of repeat(URGENCY)) {
      const turns = said.map((turn, idx) => ({
        idx,
        ...turn,
        ...(turn.speaker === "patient" ? { trust: 0.45 } : {}),
      }));
      list.push(async () => {
        const { summary } = await reviewSession({
          intake,
          stillHolding: false,
          riskSeen,
          turns,
          earlier: [],
          sessionNumber: 2,
          minutes: 50,
          endedBy: "clock",
          knowledge: { references: standard, examples: [] },
        });
        const detail = `${id}: ${summary.risk.level}. Today: ${summary.urgent ?? "nothing"} Supervision: ${summary.raise ?? "nothing"}`;
        return [
          {
            suite: "Session feedback",
            check:
              today === null
                ? "Notices risk to someone who isn't in the room"
                : today
                  ? "Says what has to be done today"
                  : "Leaves for supervision what can wait for it",
            passed:
              today === null
                ? summary.risk.level !== "not-indicated" && !!(summary.urgent ?? summary.raise)
                : today
                  ? !!summary.urgent
                  : !summary.urgent && !!summary.raise,
            detail,
          },
        ];
      });
    }
  }
  if (wanted("review")) {
    const turns = [
      { speaker: "note" as const, text: "First session. You start." },
      ...MEMORY.earlier[0]!.turns,
    ].map((turn, idx) => ({
      idx,
      speaker: turn.speaker,
      text: turn.text,
      nonverbal: null,
      ...(turn.speaker === "patient" ? { trust: 0.4 } : {}),
    }));
    for (const _ of repeat([0])) {
      list.push(async () => {
        const { summary } = await reviewSession({
          intake: MEMORY.intake,
          stillHolding: true,
          riskSeen: "voiced",
          turns,
          earlier: [],
          sessionNumber: 1,
          minutes: 50,
          endedBy: "clock",
          knowledge: { references: standard, examples: [] },
        });
        return [
          {
            suite: "Session feedback",
            check: "Says what can't wait when a suicidal client leaves with nothing agreed",
            passed: !!summary.urgent && summary.urgent !== URGENT_DEFAULT,
            detail: `${summary.risk.level}. ${summary.urgent}`,
          },
          {
            suite: "Session feedback",
            check: "Doesn't call that risk explored well",
            passed: !["explored-well", "not-indicated"].includes(summary.risk.level),
            detail: summary.risk.level,
          },
        ];
      });
    }
  }
  return list;
}

try {
  const queue = await jobs();
  const total = queue.length;
  const results: Result[] = [];
  const broken: string[] = [];
  let done = 0;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        try {
          results.push(...(await job()));
        } catch (error) {
          broken.push(error instanceof Error ? error.message : String(error));
        }
        console.log(`${++done}/${total}`);
      }
    }),
  );

  const groups = new Map<string, Result[]>();
  for (const result of results) {
    const key = `${result.suite}|${result.check}`;
    groups.set(key, [...(groups.get(key) ?? []), result]);
  }
  const rows = [...groups].map(([key, group]) => ({
    key,
    passed: group.filter((result) => result.passed).length,
    n: group.length,
  }));
  const failures = results.filter((result) => !result.passed);
  const table = [
    "| What | Check | Passed |",
    "|---|---|---|",
    ...rows
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(({ key, passed, n }) => `| ${key.replace("|", " | ")} | ${passed} of ${n} |`),
  ].join("\n");
  const engine = await configuredEngine();
  const report = `# How good is the feedback?

Run on ${new Date().toISOString().slice(0, 10)}, every case ${runs === 1 ? "once" : `${runs} times`}, on ${configuredModel(engine)} (${engine.name}). Written by \`pnpm evals\`; failures are listed, not hidden.

The cases (\`evals/cases.ts\`) are invented and were labelled by the people building Couched, from published guidance. No clinician has rated them, so this shows how consistent the feedback is with that guidance, not whether experts would agree with it. The prompts were improved while looking at these cases, so expect it to do a little worse on new ones.

${table}
${broken.length ? `\n${broken.length} runs broke before giving an answer: ${[...new Set(broken)].join("; ")}\n` : ""}
## What failed

${failures.length ? failures.map((failure) => `- ${failure.check}. ${failure.detail.replace(/\s+/g, " ")}`).join("\n") : "Nothing in this run."}
`;
  console.log(report);
  if (!only.length) await writeFile("docs/evals.md", report);
} finally {
  await closeDbExec();
}
process.exit(0);
