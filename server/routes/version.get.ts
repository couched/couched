/** Which build of the page this is, for pages that have been open since an earlier one (app/couched/newest.ts). */
import { defineEventHandler } from "h3";

export default defineEventHandler(async () => {
  const { assets } = await import("virtual:react-router/server-build");
  return new Response(assets.version, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
});
