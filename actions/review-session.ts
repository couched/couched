import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { reviewView } from "../server/patients/review-view.js";
import { getReview } from "../server/patients/reviews.js";
import { ReviewOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Feedback on a whole ended session: risk first, key moments with the therapist's words, how it ended, trust, one skill to practise and a reflective question. For single replies use evaluate-reply. Written once, then kept. Never reveals what the patient hasn't said.",
  schema: z.object({ sessionId: z.string().min(1).describe("An ended session's id") }),
  outputSchema: ReviewOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["feedback", "how did I do", "debrief", "review the session", "evaluate"],
  run: async (args, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      const { stored, session } = await getReview(owner, args.sessionId);
      return reviewView(stored, session);
    });
  },
});
