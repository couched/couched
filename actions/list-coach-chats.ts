import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { listCoachChats } from "../server/patients/coach-notes.js";
import { ChatSummaryOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "The therapist's chats with the Coach at home, latest first, each named by its first question. For the in-app chat.",
  schema: z.object({}),
  outputSchema: z.object({ chats: z.array(ChatSummaryOut) }),
  http: { method: "GET" },
  mcpTool: false,
  errors: patientErrors,
  run: async (_args, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => ({ chats: await listCoachChats(owner) }));
  },
});
