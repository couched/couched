import { defineEventHandler } from "h3";

import { PUBLIC_PATHS } from "../../app/public-pages/paths.js";
import { sitemapXml, siteFrom } from "../domain/found.js";

export default defineEventHandler(
  () =>
    new Response(sitemapXml(siteFrom(process.env), PUBLIC_PATHS), {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    }),
);
