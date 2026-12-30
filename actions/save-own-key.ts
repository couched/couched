import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { wrongKey } from "../server/domain/spending.js";
import { myUse } from "../server/usage/mine.js";
import { canKeepKeys, saveOwnKey, tryKey } from "../server/usage/own-key.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";
import { UseOut } from "./_lib/use-out.js";

export default defineAction({
  description:
    "Try a Claude API key with one tiny message and, if it works, keep it encrypted and use it for this person's AI calls from now on. In the app only: a key should never go through a chat.",
  schema: z.object({ key: z.string().trim().min(1).max(300) }),
  outputSchema: UseOut,
  mcpTool: false,
  // Not even a shortened copy of the key in the audit trail.
  audit: { recordInputs: false },
  errors: patientErrors,
  run: async ({ key }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      if (!canKeepKeys())
        patientErrors.fail(
          "This site isn’t set up to keep keys safely yet. Whoever runs it needs to set SECRETS_ENCRYPTION_KEY.",
          "own_key",
          { statusCode: 503 },
        );
      const wrong = wrongKey(key) ?? (await tryKey(key));
      if (wrong) patientErrors.fail(wrong, "own_key", { statusCode: 422 });
      await saveOwnKey(owner, key);
      return myUse(owner);
    });
  },
});
