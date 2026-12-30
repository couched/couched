import { expect, it } from "vitest";

import { someone } from "../../test/people.js";
import { getDb, schema } from "../db/index.js";
import { countTry } from "./tries.js";

const NOON = new Date("2027-01-04T12:00:00Z");
const HOME = "81.2.69.142";
const tryTimes = (
  times: number,
  from: () => { address: string | null; account: string | null },
  now = NOON,
) => Promise.all(Array.from({ length: times }, () => countTry("login", from(), now)));

it("stops guessing one account's password, also when the guesses come all at once", async () => {
  const account = someone();
  const waits = await tryTimes(50, () => ({ address: HOME, account }));
  expect(waits.filter((wait) => wait === null)).toHaveLength(20);
  expect(waits.find((wait) => wait !== null)).toBe(15);
  // Written differently it is still the same account.
  expect(
    await countTry("login", { address: HOME, account: ` ${account.toUpperCase()}` }, NOON),
  ).toBe(15);
});

it("stops one account being guessed from many places", async () => {
  const account = someone();
  let n = 0;
  const waits = await tryTimes(120, () => ({ address: `81.2.70.${n++}`, account }));
  expect(waits.filter((wait) => wait === null)).toHaveLength(100);
});

it("doesn't let one place lock somebody else out, however long it goes on", async () => {
  const account = someone();
  for (const quarter of [0, 1, 2, 3])
    await tryTimes(
      150,
      () => ({ address: "81.2.73.1", account }),
      new Date(NOON.getTime() + quarter * 15 * 60_000),
    );
  const later = new Date(NOON.getTime() + 50 * 60_000);
  expect(await countTry("login", { address: "81.2.73.2", account }, later)).toBeNull();
});

it("lets them try again later, and leaves everyone else alone", async () => {
  const account = someone();
  await tryTimes(30, () => ({ address: "81.2.71.1", account }));
  expect(await countTry("login", { address: "81.2.71.2", account: someone() }, NOON)).toBeNull();
  expect(
    await countTry(
      "login",
      { address: "81.2.71.1", account },
      new Date(NOON.getTime() + 15 * 60_000),
    ),
  ).toBeNull();
});

it("gives people behind one proxy more room between them", async () => {
  const waits = await Promise.all(
    Array.from({ length: 100 }, () =>
      countTry("register", { address: "172.18.0.1", account: someone() }, NOON),
    ),
  );
  expect(waits.every((wait) => wait === null)).toBe(true);
});

it("keeps nobody's address or email", async () => {
  const account = someone();
  await countTry("login", { address: "81.2.72.1", account }, NOON);
  const kept = JSON.stringify(await getDb().select().from(schema.tries));
  expect(kept).not.toContain("81.2.72.1");
  expect(kept).not.toContain(account);
});
