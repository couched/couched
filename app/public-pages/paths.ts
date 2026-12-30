/** Every page anyone may read without an account, and search engines may list. */
import { SKILL_IDS } from "../../server/domain/skills";
import { skillPath } from "./skill-pages";

export const PUBLIC_PATHS: readonly string[] = [
  "/",
  "/how-it-works",
  "/skills",
  "/privacy",
  ...SKILL_IDS.map(skillPath),
];
