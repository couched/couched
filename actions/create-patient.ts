import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { createPatient } from "../server/patients/patients.js";
import { PatientFileOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    'Create a patient. Give exactly one of: "description" (the therapist\'s words, e.g. "a nurse in her thirties with panic attacks") or "random": true. Returns the new patient\'s file.',
  schema: z
    .object({
      description: z
        .string()
        .min(5)
        .max(2000)
        .optional()
        .describe("The therapist's description of the kind of client they want to practise with"),
      random: z.boolean().optional().describe("True for a random patient"),
    })
    .refine((args) => (args.description !== undefined) !== (args.random === true), {
      message: 'Give exactly one of "description" or "random": true.',
    }),
  outputSchema: PatientFileOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["new patient", "custom patient", "make a client", "surprise me"],
  run: async (args, ctx) => {
    const owner = requireUser(ctx);
    const request =
      args.description !== undefined
        ? { description: args.description }
        : { random: true as const };
    return withPatientErrors(() => createPatient(owner, request));
  },
});
