import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { disagreeInPractice } from "../server/patients/practice-replies.js";
import { disagree } from "../server/patients/replies.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";
import { at, onePlace, replyPlace } from "./_lib/reply-place.js";

export default defineAction({
  description:
    "Mark that the therapist disagrees with how one approach rated a reply, or take that back. The rating stays; it shows where the feedback may be wrong.",
  schema: z
    .object({
      ...replyPlace,
      approach: z.string().min(1).max(80).describe("The approach's id in the evaluation"),
      disagree: z.boolean(),
    })
    .refine(...onePlace),
  outputSchema: z.object({ disagreed: z.array(z.string()) }),
  mcpTool: true,
  errors: patientErrors,
  run: async ({ turnIdx, approach, disagree: on, ...place }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => ({
      disagreed: await at(place, {
        session: (id) => disagree(owner, id, turnIdx, approach, on),
        scene: (id) => disagreeInPractice(owner, id, turnIdx, approach, on),
      }),
    }));
  },
});
