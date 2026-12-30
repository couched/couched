import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { howItLanded } from "../server/patients/replies.js";
import { LandedOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "After a session: how one of the therapist's replies landed with the patient, whether they opened up, stayed the same or pulled back, and how it felt to them. Ask the therapist to guess first. Never gives away anything the patient hasn't said.",
  schema: z.object({
    sessionId: z.string().min(1).describe("An ended session's id"),
    turnIdx: z.number().int().min(0).describe("The reply"),
  }),
  outputSchema: LandedOut,
  http: { method: "GET" },
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["what did the patient think", "how did they take it", "patient's view"],
  run: async ({ sessionId, turnIdx }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => howItLanded(owner, sessionId, turnIdx));
  },
});
