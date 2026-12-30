import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { draftSkill } from "../server/agents/practice.js";
import { DraftedSkillOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Turn something the therapist wants to practise, in their own words, into a skill: a short name and what a good reply would do. Show them the wording and let them change it before start-practice, because replies are judged on it. Says why when it can't be practised here.",
  schema: z.object({
    wish: z
      .string()
      .trim()
      .min(2)
      .max(400)
      .describe("What they want to practise, and with whom if they said"),
  }),
  outputSchema: DraftedSkillOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["custom skill", "own skill", "practise something else"],
  run: async ({ wish }, ctx) => {
    requireUser(ctx);
    return withPatientErrors(() => draftSkill({ wish }));
  },
});
