import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { APPROACH_IDS, approachIdFor, BANDS, FIRST_VIEWS } from "../server/domain/approaches.js";
import { evaluatePractice } from "../server/patients/practice-replies.js";
import { evaluateReply } from "../server/patients/replies.js";
import { EvaluationOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";
import { at, onePlace, replyPlace } from "./_lib/reply-place.js";

export default defineAction({
  description:
    "Evaluate one of the therapist's replies, during a session or after it, or in a practice scene, from several points of view at once: CBT, DBT, person-centred, psychodynamic and general, unless others are asked for. Each gives a score out of 10, an assessment, and what it would have said instead. While someone's safety is in question, the reply is judged on that alone. Judged only on what was known at that moment. Another point of view can be added later. What is written is kept.",
  schema: z
    .object({
      ...replyPlace,
      approaches: z
        .array(z.string().trim().min(2).max(60))
        .min(1)
        .max(8)
        .default([...FIRST_VIEWS])
        .describe(
          `Leave out for the usual ones. Otherwise any of ${APPROACH_IDS.join(", ")}, or another approach by name, such as Gestalt`,
        ),
      ownView: z
        .enum(BANDS)
        .nullable()
        .default(null)
        .describe("What the therapist thought of it themselves, only if they said"),
      aim: z
        .string()
        .trim()
        .max(300)
        .nullable()
        .default(null)
        .describe(
          "What the therapist wanted to do with this reply, in their own words, only if they said before seeing any evaluation of it. Never made up for them",
        ),
    })
    .refine(...onePlace),
  outputSchema: EvaluationOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["evaluate", "rate my reply", "what could I have said", "alternatives"],
  run: async ({ turnIdx, approaches, ownView, aim, ...place }, ctx) => {
    const owner = requireUser(ctx);
    const views = approaches.map(approachIdFor);
    return withPatientErrors(() =>
      at(place, {
        session: (id) => evaluateReply(owner, id, turnIdx, views, { view: ownView, aim }),
        scene: (id) => evaluatePractice(owner, id, turnIdx, views, { aim }),
      }),
    );
  },
});
