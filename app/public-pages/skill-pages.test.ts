import { describe, expect, it } from "vitest";

import { SKILL_IDS } from "../../server/domain/skills";
import { PUBLIC_PATHS } from "./paths";
import { SKILL_PAGES, skillAt, skillPath } from "./skill-pages";

describe("the page of each skill", () => {
  it("has an address of its own, and is in the sitemap", () => {
    expect(new Set(PUBLIC_PATHS).size).toBe(PUBLIC_PATHS.length);
    for (const id of SKILL_IDS) {
      expect(SKILL_PAGES[id].slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(skillAt(SKILL_PAGES[id].slug)).toBe(id);
      expect(PUBLIC_PATHS).toContain(skillPath(id));
    }
    expect(skillAt("nothing")).toBeNull();
  });
  it("fits in a search result", () => {
    for (const id of SKILL_IDS) {
      const { title, description } = SKILL_PAGES[id];
      expect(title.length, title).toBeLessThanOrEqual(60);
      expect(description.length, description).toBeLessThanOrEqual(160);
    }
    const said = SKILL_IDS.map((id) => SKILL_PAGES[id].description);
    expect(new Set(said).size).toBe(said.length);
  });
  it("leads on to three others, and every page is led to", () => {
    const led = new Set(SKILL_IDS.flatMap((id) => SKILL_PAGES[id].next));
    for (const id of SKILL_IDS) {
      expect(new Set([id, ...SKILL_PAGES[id].next]).size).toBe(4);
      expect(led, id).toContain(id);
    }
  });
});
