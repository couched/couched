import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { listSkills } from "../server/patients/practice.js";
import { SkillsOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "The skills a therapist can practise one at a time in short scenes (start-practice), such as asking about suicide or repairing a rupture. The ones their session feedback keeps suggesting come first.",
  schema: z.object({}),
  outputSchema: SkillsOut,
  http: { method: "GET" },
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["what should I practise", "drills", "skills", "exercises"],
  run: async (_args, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => listSkills(owner));
  },
});
