import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { BANDS } from "../server/domain/approaches.js";
import { setOwnView } from "../server/patients/replies.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Keep what the therapist thought of their own reply, beside its evaluation, so they can compare the two.",
  schema: z.object({
    sessionId: z.string().min(1),
    turnIdx: z.number().int().min(0).describe("The evaluated reply"),
    ownView: z.enum(BANDS),
  }),
  outputSchema: z.object({ turnIdx: z.number().int(), ownView: z.enum(BANDS) }),
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  run: async ({ sessionId, turnIdx, ownView }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => setOwnView(owner, sessionId, turnIdx, ownView));
  },
});
