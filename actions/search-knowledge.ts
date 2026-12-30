import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { APPROACH_IDS } from "../server/domain/approaches.js";
import { searchKnowledge } from "../server/rag/search.js";
import { requireUser } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Search Couched's knowledge base: the approach rubrics (CBT, IFS, psychodynamic, person-centred, motivational interviewing, ACT), the safety standard, short notes on OCD, trauma, drinking, ruptures and UK safeguarding, the CTRS and PCEPS rating scales, published manuals (CBT for depression, brief CBT, safety planning, trauma, motivational interviewing, brief psychodynamic therapy, suicide risk, the WHO's helping skills), open papers on DBT, IFS, defences, transference and ruptures, and real counselling exchanges from AnnoMI. Hybrid full-text and vector search. Each result has a citation and where it is from.",
  schema: z.object({
    query: z.string().min(2).max(1000).describe("What to look for, in plain words"),
    k: z.number().int().min(1).max(20).default(5),
    kinds: z
      .array(z.enum(["rubric", "scale", "guidance", "examples"]))
      .optional()
      .describe("Limit to rubrics, rating scales, guidance or real-session examples"),
    approach: z
      .enum(APPROACH_IDS)
      .optional()
      .describe("Limit to one approach's rubric, scale, manuals and papers"),
  }),
  outputSchema: z.object({
    results: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        kind: z.string(),
        headingPath: z.string(),
        text: z.string(),
        citation: z.string(),
        url: z.string().nullable(),
      }),
    ),
  }),
  http: { method: "GET" },
  mcpTool: true,
  searchHints: [
    "rubric",
    "rating scale",
    "CTRS",
    "PCEPS",
    "suicide risk guidance",
    "treatment manual",
    "defence mechanisms",
    "how do counsellors respond",
    "examples",
  ],
  run: async (args, ctx) => {
    requireUser(ctx);
    const passages = await searchKnowledge(args.query, {
      k: args.k,
      ...(args.kinds ? { kinds: args.kinds } : {}),
      ...(args.approach ? { approach: args.approach } : {}),
    });
    return {
      results: passages.map(({ id, title, kind, headingPath, text, citation, url }) => ({
        id,
        title,
        kind,
        headingPath,
        text,
        citation,
        url,
      })),
    };
  },
});
