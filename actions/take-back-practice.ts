import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { takeBackPractice } from "../server/patients/practice-replies.js";
import { SceneFileOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Take back one of the therapist's replies in a practice scene, and everything after it: the scene goes on from before it. Returns the words taken back and the scene as it is now. The next answer at that moment is compared with them.",
  schema: z.object({
    sceneId: z.string().min(1).describe("The scene's id from start-practice"),
    idx: z
      .number()
      .int()
      .min(0)
      .describe("The reply to take back: idx from answer-practice or get-scene"),
  }),
  outputSchema: z.object({ text: z.string(), scene: SceneFileOut }),
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  run: async ({ sceneId, idx }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => takeBackPractice(owner, sceneId, idx));
  },
});
