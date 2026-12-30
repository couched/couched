/** Making a patient: whoever the therapist describes, or someone new each time. */
import { expect, it } from "vitest";

import { someone } from "../../test/people.js";
import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { createPatient, getPatientFile, getPatientProfile, listPatients } from "./patients.js";
import { startSession } from "./sessions.js";

const made = () => createFakeEngine([{ tool: RUTH }]);

it("is made from a description, and kept as theirs", async () => {
  const owner = someone();
  const file = await createPatient(
    owner,
    { description: "A teacher who can't sleep" },
    { engine: made() },
  );
  expect(file.intake.name).toBe(RUTH.intake.name);
  expect((await listPatients(owner)).map(({ id }) => id)).toEqual([file.id]);
  expect(await listPatients(someone())).toEqual([]);
});

it("is made from whatever the therapist describes, however it's written", async () => {
  const engine = made();
  const description =
    "My client is called Sarah, DOB 12/03/1984. Bipolar, on lithium, two admissions, lives with her mother.";
  const file = await createPatient(someone(), { description }, { engine });
  expect(JSON.stringify(engine.calls[0]?.messages)).toContain(description);
  expect(file.intake.fromDescription).toBe(description);
});

it("is someone other than the ones they already have", async () => {
  const owner = someone();
  await createPatient(owner, { random: true }, { engine: made() });
  const engine = made();
  await createPatient(owner, { random: true }, { engine });
  expect(JSON.stringify(engine.calls[0]?.messages)).toContain(
    `unlike any of these: ${RUTH.intake.name}.`,
  );
});

it("has a full profile for whoever opens it, and none of it in the ordinary file", async () => {
  const owner = someone();
  const { id } = await createPatient(owner, { random: true }, { engine: made() });
  const secret = RUTH.unsaid.find((item) => item.id === "work")!;
  const all = await getPatientProfile(owner, id);
  expect(all.parts.defences).toEqual(RUTH.hidden.defenses);
  expect(all.parts.deeper).toHaveLength(3);
  expect(all.toldYou).toEqual([]);
  expect(all.about).toMatch(/^52, /);

  const ordinary = JSON.stringify([
    await getPatientFile(owner, id),
    await listPatients(owner),
    await startSession(owner, id),
  ]);
  for (const hidden of [secret.content, RUTH.hidden.circumstances, ...RUTH.hidden.coreBeliefs])
    expect(ordinary).not.toContain(hidden);
});
