import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { askCoach } from "../server/patients/ask-coach.js";
import { CoachAnswerOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Ask Couched's Coach something. It answers, grounded in the knowledge base where that helps, or picks one action for the app to run (create a patient, start a session, change or delete a patient, show a patient's past sessions, practise a skill, end the session). After a session it can discuss that session and its feedback. In a session, it's an aside the patient never hears. For the in-app chat; MCP clients call the patient actions and search-knowledge directly.",
  schema: z.object({
    message: z.string().min(1).max(2000),
    history: z
      .array(z.object({ role: z.enum(["therapist", "coach"]), text: z.string().max(8000) }))
      .max(30)
      .default([]),
    sessionId: z
      .string()
      .nullable()
      .default(null)
      .describe(
        "The open session, when this is an aside; or the ended session they're asking about",
      ),
    sceneId: z
      .string()
      .nullable()
      .default(null)
      .describe("The practice scene in front of them, when practising a skill"),
    chatId: z
      .string()
      .max(64)
      .nullable()
      .default(null)
      .describe("The chat at home this belongs to; null starts a new one"),
    about: z
      .object({
        text: z.string().max(2000),
        tried: z.boolean(),
        after: z.string().max(4000).nullable().default(null),
        note: z.string().max(4000).nullable().default(null),
      })
      .nullable()
      .default(null)
      .describe(
        "The whole reply a question is about; tried when it was said again outside the session; after, what the patient had just said (null for the opening line); note, what the evaluation said",
      ),
    awaitingDescription: z.boolean().default(false),
  }),
  outputSchema: CoachAnswerOut,
  mcpTool: false,
  errors: patientErrors,
  run: async (question, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => askCoach(owner, question));
  },
});
