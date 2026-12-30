import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { SKILL_IDS } from "../server/domain/skills.js";
import { startPractice } from "../server/patients/practice.js";
import { OwnSkillIn, SceneOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Something to practise: a short scene for one therapy skill, a few lines with someone new, stopped at the moment the skill is for. Show the scene, let the therapist write what they'd say next, ask how they think it went, then send it to answer-practice. Without a skill, one is picked and not named until they've answered. It can be with someone they describe, or with one of their own patients: then it's a made-up moment, not part of that patient's sessions.",
  schema: z
    .object({
      skill: z
        .enum(SKILL_IDS)
        .nullable()
        .default(null)
        .describe("A skill from list-skills, or null for any"),
      own: OwnSkillIn.nullable()
        .default(null)
        .describe("A skill of their own instead, from draft-skill, with any changes they made"),
      who: z
        .string()
        .trim()
        .max(300)
        .nullable()
        .default(null)
        .describe(
          'The client to practise with, in their words, if they said, e.g. "a teenager who jokes about everything"; null for anyone',
        ),
      patientId: z
        .string()
        .min(1)
        .nullable()
        .default(null)
        .describe("Or one of their own patients, from list-patients"),
    })
    .refine(({ who, patientId }) => !(who && patientId), {
      message: 'Give "who" or "patientId", not both.',
      path: ["who"],
    }),
  outputSchema: SceneOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["practise a skill", "drill", "exercise", "short scene"],
  run: async ({ skill, own, who, patientId }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => startPractice(owner, own ?? skill, { who, patientId }));
  },
});
