import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { myUse } from "../server/usage/mine.js";
import { removeOwnKey } from "../server/usage/own-key.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";
import { UseOut } from "./_lib/use-out.js";

export default defineAction({
  description:
    "Delete the therapist's own Claude key from Couched. Their daily limit applies again.",
  schema: z.object({}),
  outputSchema: UseOut,
  mcpTool: false,
  errors: patientErrors,
  run: async (_args, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      await removeOwnKey(owner);
      return myUse(owner);
    });
  },
});
