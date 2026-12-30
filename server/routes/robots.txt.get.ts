import { defineEventHandler } from "h3";

import { robotsTxt, siteFrom } from "../domain/found.js";

export default defineEventHandler(
  () =>
    new Response(robotsTxt(siteFrom(process.env)), {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    }),
);
