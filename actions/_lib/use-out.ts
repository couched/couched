import { z } from "zod";

/** Someone's own use, as the page gets it. Money is in millionths of a dollar. */
export const UseOut = z.object({
  spent: z.number(),
  limit: z.number().nullable().describe("Null: no limit"),
  backAt: z.string(),
  ownKey: z.object({ ending: z.string(), month: z.number() }).nullable(),
  admin: z.boolean(),
  unread: z.number().describe("For an admin: messages from the contact form not read yet"),
});
