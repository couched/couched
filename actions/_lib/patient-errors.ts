/**
 * Shared error handling for the patient actions. Service and model errors
 * become typed action errors, so the Coach, the UI and MCP clients can branch
 * on the code instead of reading the message.
 */
import { type ActionRunContext, defineActionErrors, fail } from "@agent-native/core/action";

import { AccountGone, askedNow } from "../../server/account/gone.js";
import { modelLimit } from "../../server/domain/model-limit.js";
import { GenerateError } from "../../server/llm/generate.js";
import { TOOK_TOO_LONG, withPatience } from "../../server/llm/patience.js";
import { PatientError } from "../../server/patients/errors.js";
import { admins, isAdmin } from "../../server/usage/limits.js";
import { asOneThing, LimitError, UnownedCall } from "../../server/usage/meter.js";

export const patientErrors = defineActionErrors(
  "not_found",
  "session_open",
  "session_ended",
  "unknown_approach",
  "model_unavailable",
  "model_invalid",
  // Out of AI for today: theirs, everyone's, or the account is paused.
  "limit",
  "site_limit",
  "paused",
  // What Couched itself runs on (a subscription, an API account) is used up for now.
  "model_limit",
  // Their own Claude key stopped working.
  "own_key",
  // The contact form has had enough for today.
  "too_many",
);

/**
 * Sends MCP clients the whole result. Without it the framework shortens what a
 * write returns to one line or 2,000 characters, and the patient's email or half
 * the feedback never arrives.
 */
export const WHOLE_RESULT = { mcpOutputSchema: true, outputErrorStrategy: "strict" } as const;

const CODES = {
  "not-found": "not_found",
  "session-open": "session_open",
  "session-ended": "session_ended",
  "not-a-reply": "not_found",
  "not-an-approach": "unknown_approach",
} as const;

export function requireUser(ctx: ActionRunContext | undefined): string {
  return (
    ctx?.userEmail ??
    fail("Sign in to practise with patients.", { statusCode: 401, errorCode: "unauthenticated" })
  );
}

/** The admin page, for the people named in COUCHED_ADMIN_EMAIL. For anyone else it isn't there. */
export function requireAdmin(ctx: ActionRunContext | undefined): string {
  const email = requireUser(ctx);
  return isAdmin(email)
    ? email
    : patientErrors.fail("Not found.", "not_found", { statusCode: 404 });
}

/** Run service code and translate its failures. `finishing`: it ends something, so it may go a little over today's limit. */
export async function withPatientErrors<T>(
  work: () => Promise<T>,
  options: { finishing?: boolean } = {},
): Promise<T> {
  try {
    return await withPatience(() => askedNow(() => asOneThing(work, options)));
  } catch (error) {
    if (error instanceof LimitError) {
      patientErrors.fail(error.message, error.code === "site-limit" ? "site_limit" : error.code, {
        statusCode: error.code === "paused" ? 403 : 429,
      });
    }
    if (error instanceof UnownedCall || error instanceof AccountGone)
      fail(error.message, { statusCode: 401, errorCode: "unauthenticated" });
    if (error instanceof PatientError) {
      patientErrors.fail(error.message, CODES[error.code], { statusCode: error.status });
    }
    if (error instanceof GenerateError) {
      if (error.code === "own-key")
        patientErrors.fail(error.message, "own_key", { statusCode: 402 });
      if (error.code === "invalid-result" || error.code === "no-result") {
        patientErrors.fail("The model's answer didn't fit. Try again.", "model_invalid", {
          statusCode: 502,
        });
      }
      const limit = modelLimit(error.message);
      if (limit?.kind === "used-up")
        patientErrors.fail(
          `Couched is out of AI ${limit.until ? `until ${limit.until}` : "for now"}. Nothing is lost.`,
          "model_limit",
          { statusCode: 429 },
        );
      if (limit?.kind === "busy")
        patientErrors.fail("The AI is busy. Try again in a minute.", "model_unavailable", {
          statusCode: 503,
        });
      patientErrors.fail(modelMessage(error), "model_unavailable", { statusCode: 503 });
    }
    throw error;
  }
}

function modelMessage(error: GenerateError): string {
  if (error.code === "refused") return "The model declined to answer. Rephrase and try again.";
  if (error.code === "aborted") return "The request was cancelled.";
  if (error.message === TOOK_TOO_LONG) return "That took too long. Try again.";
  // Where there is an admin, whoever reads this can't change the setup.
  if (admins().length) return "The AI isn’t answering right now. Try again in a few minutes.";
  return "No model is available right now. Check the model setup in .env (see the README), then try again.";
}
