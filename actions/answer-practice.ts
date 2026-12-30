import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { BANDS } from "../server/domain/approaches.js";
import { answerPractice } from "../server/patients/practice-replies.js";
import { AnsweredOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Answer a practice scene, as the therapist, word for word. Judged on that one skill: Helpful, Mixed or Missed it, what it did, and what the person says back. The next answer carries on from there. To say it another way at the same moment, pass that reply's idx as insteadOf. Offer the examples only if they ask, or after they've tried again.",
  schema: z.object({
    sceneId: z.string().min(1).describe("The scene's id from start-practice"),
    text: z.string().min(1).max(2000).describe("Exactly what the therapist says"),
    ownView: z
      .enum(BANDS)
      .nullable()
      .default(null)
      .describe("What they think of their own reply, if they said"),
    insteadOf: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("The idx of a reply to replace: it and everything after it are taken back first"),
  }),
  outputSchema: AnsweredOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  run: async ({ sceneId, text, ownView, insteadOf }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => answerPractice(owner, sceneId, text, ownView, { insteadOf }));
  },
});
