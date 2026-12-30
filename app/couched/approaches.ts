/** The approaches a reply or a session can be seen from, with the colour each one has. */
export const APPROACHES = [
  { id: "cbt", name: "CBT", tint: "l-cbt" },
  { id: "dbt", name: "DBT", tint: "l-dbt" },
  { id: "personCentred", name: "Person-centred", tint: "l-pc" },
  { id: "psychodynamic", name: "Psychodynamic", tint: "l-psy" },
  { id: "general", name: "General", tint: "l-general" },
  { id: "ifs", name: "IFS", tint: "l-ifs" },
  { id: "mi", name: "Motivational interviewing", tint: "l-mi" },
  { id: "act", name: "ACT", tint: "l-act" },
] as const;
export type ApproachId = (typeof APPROACHES)[number]["id"];
