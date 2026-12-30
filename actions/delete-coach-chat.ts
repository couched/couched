import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { deleteCoachChat } from "../server/patients/coach-notes.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Delete one of the therapist's chats with the Coach at home. The Coach forgets it too. Patients, sessions and what was asked about them stay.",
  schema: z.object({ id: z.string().min(1).describe("The chat's id from list-coach-chats") }),
  outputSchema: z.object({ id: z.string() }),
  http: { method: "DELETE" },
  mcpTool: false,
  needsApproval: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      await deleteCoachChat(owner, id);
      return { id };
    });
  },
});
