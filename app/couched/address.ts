import { SKILL_IDS, type SkillId } from "../../server/domain/skills";

/** What the address says is open. The other way round, `pathTo` says where something lives. */
export type Address =
  | { at: "home" }
  | { at: "chat"; id: string }
  | { at: "session"; id: string }
  | { at: "practice"; id: string | null };

export function addressOf(pathname: string): Address {
  const [, place, id = null, ...more] = pathname.replace(/\/+$/, "").split("/");
  if (more.length) return { at: "home" };
  if ((place === "chat" || place === "session") && id) return { at: place, id };
  return place === "practice" ? { at: "practice", id } : { at: "home" };
}

export function pathTo(address: Address): string {
  if (address.at === "home") return "/";
  return address.id ? `/${address.at}/${address.id}` : `/${address.at}`;
}

/** /practice?skill=suicide: from the page about a skill, straight to practising it. */
export function skillIn(search: string): SkillId | null {
  const asked = new URLSearchParams(search).get("skill");
  return SKILL_IDS.find((id) => id === asked) ?? null;
}
