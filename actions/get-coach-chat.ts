import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { getCoachChat } from "../server/patients/coach-notes.js";
import { CoachNotesOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "One of the therapist's chats with the Coach at home, oldest question first. For the in-app chat.",
  schema: z.object({ id: z.string().min(1).describe("The chat's id from list-coach-chats") }),
  outputSchema: z.object({ notes: CoachNotesOut }),
  http: { method: "GET" },
  mcpTool: false,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => ({ notes: await getCoachChat(owner, id) }));
  },
});
