import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { adminNumbers } from "../server/usage/admin.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

const n = z.number();
const named = (counts: z.ZodRawShape) => z.array(z.object({ name: z.string(), ...counts }));

export default defineAction({
  description:
    "The admin page's numbers: people, sessions, money, what gets used and how the feedback does. Counts only, never what anyone wrote.",
  schema: z.object({
    days: z.coerce
      .number()
      .refine((days) => [7, 30, 90].includes(days), "7, 30 or 90")
      .default(30),
  }),
  outputSchema: z.object({
    limits: z.object({ person: n.nullable(), site: n.nullable() }),
    estimated: z.boolean(),
    today: z.object({
      newPeople: n,
      active: n,
      sessions: n,
      practised: n,
      coachQuestions: n,
      spent: n,
      atLimit: n,
    }),
    days: z.array(
      z.object({ day: z.string(), fresh: n, back: n, sessions: n, spent: n, ownKeys: n }),
    ),
    steps: named({ people: n }),
    cameFrom: named({ people: n }),
    approaches: named({ helpful: n, mixed: n, missed: n, disagreed: n }),
    skills: named({ times: n }),
    patients: z.object({ custom: n, random: n }),
    coach: z.object({ home: n, session: n, practice: n }),
    issues: n,
    jobs: z.array(
      z.object({ job: z.string(), calls: n, failed: n, typicalMs: n, slowMs: n, cost: n }),
    ),
    failures: z.array(z.object({ outcome: z.string(), times: n })),
    reused: n,
  }),
  http: { method: "GET" },
  mcpTool: false,
  errors: patientErrors,
  run: async ({ days }, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(() => adminNumbers(days));
  },
});
