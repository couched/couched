/** Patients made before migration 25 come out of it as whole people. */
import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";

import { getDb, schema } from "../db/index.js";
import { PatientProfile } from "../domain/profile.js";
import { RUTH } from "../domain/ready-made.js";
import { MIGRATIONS } from "./db.js";

const BEFORE = {
  intake: RUTH.intake,
  hidden: {
    livingSituation: "Alone; her sister lives near.",
    previousTherapy: "None.",
    openness: "Polite at first.",
    openingWords: "I'm not sleeping.",
    history: "Her brother died in March.",
    defenses: ["humour"],
    coreBeliefs: ["I should cope"],
    triggers: [
      { what: "tips", reaction: "goes flat" },
      { what: "silence", reaction: "" },
    ],
    speech: {
      length: "brief",
      register: "dry",
      habits: ["says 'quite'", "trails off"],
      nonverbal: [],
    },
    whenHurt: "stays",
    baseline: { trust: 0.3, distress: 0.4 },
    risk: RUTH.hidden.risk,
    facts: RUTH.hidden.facts,
  },
  unsaid: [
    { id: "work", content: "Nobody at work knows.", conscious: true, doorknob: false, tells: [] },
  ],
  wantsAdvice: false,
};
const WITH_PERSON = {
  ...BEFORE,
  hidden: {
    ...BEFORE.hidden,
    person: {
      personality: "Quick and proud.",
      attachment: "Avoidant.",
      communication: "Dry; brisk under stress.",
      trauma: "Her father left.",
      coping: "Sings, and drinks.",
      speechPatterns: "It's fine",
      inTheRoom: "Tests you.",
    },
  },
};

it("keeps what was known about them, in the parts it has now", async () => {
  const [plain, whole] = [randomUUID(), randomUUID()];
  for (const [id, profile] of [
    [plain, BEFORE],
    [whole, WITH_PERSON],
  ] as const)
    await getDb().execute(
      sql`INSERT INTO patients (id, owner_email, name, origin, profile, state) VALUES (${id}, 'a@example.com', 'Ruth', 'described', ${JSON.stringify(profile)}::jsonb, '{}'::jsonb)`,
    );
  const moved = MIGRATIONS.find(({ version }) => version === 25)!.sql;
  await getDb().execute(sql.raw(moved));
  await getDb().execute(sql.raw(moved));

  const now = async (id: string) => {
    const [row] = await getDb().select().from(schema.patients).where(eq(schema.patients.id, id));
    return PatientProfile.parse(row?.profile);
  };
  const older = await now(plain);
  expect(older.hidden).toMatchObject({
    demographics: "52 years old, she/her",
    relationships: "Alone; her sister lives near.",
    circumstances: "Her brother died in March.",
    communication: "dry",
    attitude: "None. Polite at first.",
    notes: "says 'quite'; trails off",
    triggers: ["tips: goes flat", "silence"],
    trauma: "",
    difficulty: "standard",
  });
  expect(older.unsaid).toEqual([{ id: "work", content: "Nobody at work knows." }]);
  expect((await now(whole)).hidden).toMatchObject({
    personality: "Quick and proud.",
    communication: "Dry; brisk under stress. Sings, and drinks.",
    notes: "It's fine; says 'quite'; trails off",
    trauma: "Her father left.",
  });
});
