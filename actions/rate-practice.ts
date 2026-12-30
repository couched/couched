import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { BANDS } from "../server/domain/approaches.js";
import { ratePractice } from "../server/patients/practice-replies.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Keep what the therapist thought of their latest reply in a practice scene, if they say. Don't ask for it.",
  schema: z.object({
    sceneId: z.string().min(1).describe("The scene's id from start-practice"),
    ownView: z.enum(BANDS).nullable().describe("What they thought, or null to clear it"),
  }),
  outputSchema: z.object({ ownView: z.enum(BANDS).nullable() }),
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  run: async ({ sceneId, ownView }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => ratePractice(owner, sceneId, ownView));
  },
});
