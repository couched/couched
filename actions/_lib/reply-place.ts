import { z } from "zod";

/** Where a reply is: in a session with a patient, or in a practice scene. */
export const replyPlace = {
  sessionId: z.string().min(1).optional().describe("The session the reply is in"),
  sceneId: z
    .string()
    .min(1)
    .optional()
    .describe("Or the practice scene it is in, instead of a session"),
  turnIdx: z
    .number()
    .int()
    .min(0)
    .describe(
      "The reply's place. In a session: therapistIdx from send-to-patient, or idx from get-session. In a scene: idx from answer-practice or get-scene",
    ),
};

export const onePlace = [
  (at: { sessionId?: string | undefined; sceneId?: string | undefined }) =>
    (at.sessionId === undefined) !== (at.sceneId === undefined),
  { message: 'Give exactly one of "sessionId" or "sceneId".', path: ["sessionId"] },
] as const satisfies [unknown, { message: string; path: string[] }];

/** Runs the one that belongs to the place given. */
export const at = <T>(
  { sessionId, sceneId }: { sessionId?: string | undefined; sceneId?: string | undefined },
  place: { session: (id: string) => Promise<T>; scene: (id: string) => Promise<T> },
): Promise<T> => (sceneId === undefined ? place.session(sessionId ?? "") : place.scene(sceneId));
