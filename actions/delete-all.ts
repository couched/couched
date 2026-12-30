import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { deleteCoachChats } from "../server/patients/coach-notes.js";
import { deletePatients } from "../server/patients/patients.js";
import { deleteScenes } from "../server/patients/practice.js";
import { requireUser } from "./_lib/patient-errors.js";

const DELETE = { patients: deletePatients, chats: deleteCoachChats, practice: deleteScenes };

export default defineAction({
  description:
    "Delete all of the therapist's patients with their sessions, or all their chats with the Coach at home, or everything they practised. The other two stay. This can't be undone.",
  schema: z.object({ what: z.enum(["patients", "chats", "practice"]) }),
  outputSchema: z.object({ what: z.string() }),
  http: { method: "DELETE" },
  mcpTool: false,
  needsApproval: true,
  run: async ({ what }, ctx) => {
    await DELETE[what](requireUser(ctx));
    return { what };
  },
});
