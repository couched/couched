import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { sayAgainInPractice } from "../server/patients/practice-replies.js";
import { sayAgain } from "../server/patients/replies.js";
import { EvaluationOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";
import { at, onePlace, replyPlace } from "./_lib/reply-place.js";

export default defineAction({
  description:
    "Say one of the therapist's evaluated replies again in their own words, and have the new words evaluated at the same moment. Works for any past session, and for a practice scene, and changes neither. To carry on from the new words, use say-instead, or answer-practice with insteadOf.",
  schema: z
    .object({
      ...replyPlace,
      text: z.string().min(1).max(2000).describe("The new words, exactly"),
    })
    .refine(...onePlace),
  outputSchema: EvaluationOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["try again", "rephrase", "retry my reply"],
  run: async ({ turnIdx, text, ...place }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() =>
      at(place, {
        session: (id) => sayAgain(owner, id, turnIdx, text),
        scene: (id) => sayAgainInPractice(owner, id, turnIdx, text),
      }),
    );
  },
});
