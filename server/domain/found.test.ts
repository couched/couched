import { describe, expect, it } from "vitest";

import { robotsTxt, sitemapXml, siteFrom } from "./found.js";

describe("being found", () => {
  const on = siteFrom({ COUCHED_URL: "https://couched.example/", COUCHED_SEARCH: "on" });

  it("is off unless it is turned on", () => {
    expect(siteFrom({ COUCHED_URL: "https://couched.example" }).listed).toBe(false);
    expect(siteFrom({ COUCHED_URL: "https://couched.example", COUCHED_SEARCH: "off" }).listed).toBe(
      false,
    );
    expect(on).toEqual({ address: "https://couched.example", listed: true });
  });
  it("is never on for a copy on someone's own machine", () => {
    expect(siteFrom({ COUCHED_SEARCH: "on" })).toEqual({
      address: "http://localhost:4280",
      listed: false,
    });
  });
  it("closes the whole site, or none of it", () => {
    expect(robotsTxt({ ...on, listed: false })).toContain("Disallow: /\n");
    expect(robotsTxt(on)).not.toContain("Disallow");
    expect(robotsTxt(on)).toContain("Sitemap: https://couched.example/sitemap.xml");
  });
  it("lists whole addresses", () => {
    expect(sitemapXml(on, ["/", "/skills"])).toContain("<loc>https://couched.example/skills</loc>");
  });
});
