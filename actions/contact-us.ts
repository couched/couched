import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { keepMessage } from "../server/usage/messages.js";
import { patientErrors, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Send a message to whoever runs this site, from the contact form. Anyone may, signed in or not.",
  schema: z.object({
    name: z.string().trim().min(1).max(80),
    email: z
      .string()
      .trim()
      .max(200)
      .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
    text: z.string().trim().min(1).max(4000),
    website: z
      .string()
      .max(200)
      .default("")
      .describe("Hidden on the page, so only a robot fills it in"),
  }),
  outputSchema: z.object({ sent: z.boolean() }),
  agentTool: false,
  // The one action open to people without an account.
  requiresAuth: false,
  maxBodyBytes: 40_000,
  // The message is kept once, where the admin can delete it.
  audit: { recordInputs: false },
  errors: patientErrors,
  run: async ({ name, email, text, website }, ctx) => {
    // A robot is told it worked, so it doesn't try another way.
    if (website) return { sent: true };
    return withPatientErrors(async () => {
      const no = await keepMessage({ name, email, text, account: ctx?.userEmail ?? null });
      if (no) patientErrors.fail(no, "too_many", { statusCode: 429 });
      return { sent: true };
    });
  },
});
