import { describe, expect, it } from "vitest";

import {
  adminsFrom,
  costOf,
  dayOf,
  DEFAULT_LIMITS,
  dollars,
  keyTrouble,
  MICROS,
  nextDay,
  refusal,
  type Standing,
  TO_FINISH,
  wrongKey,
} from "./spending.js";

const tokens = (
  inputTokens: number,
  outputTokens: number,
  cacheReadTokens = 0,
  cacheWriteTokens = 0,
) => ({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });
const someone: Standing = {
  paused: false,
  admin: false,
  ownKey: false,
  personLimit: DEFAULT_LIMITS.person,
  personSpent: 0,
  siteLimit: DEFAULT_LIMITS.site,
  siteSpent: 0,
  finishing: false,
};

describe("what a call costs", () => {
  it("counts input and output at the model's price", () => {
    expect(costOf("claude-sonnet-5-5", tokens(4771, 308))).toBe(12_622);
    expect(costOf("sonnet", tokens(4771, 308))).toBe(12_622);
    expect(costOf("claude-haiku-5-5", tokens(1_000_000, 1_000_000))).toBe(0.6 * MICROS);
  });
  it("counts the reused part of a prompt once, at its own price", () => {
    expect(costOf("claude-sonnet-5-5", tokens(4000, 0, 3000))).toBe(2300);
    expect(costOf("claude-sonnet-5-5", tokens(4000, 0, 0, 3000))).toBe(9500);
  });
  it("doesn't guess a price", () => expect(costOf("some-other-model", tokens(1, 1))).toBeNull());
});

describe("who may make the next call", () => {
  it("stops a person at their limit, not before", () => {
    expect(refusal({ ...someone, personSpent: DEFAULT_LIMITS.person - 1 })).toBeNull();
    expect(refusal({ ...someone, personSpent: DEFAULT_LIMITS.person })).toBe("limit");
  });
  it("stops everyone when the site is at its limit, except the admin", () => {
    expect(refusal({ ...someone, siteSpent: DEFAULT_LIMITS.site })).toBe("site-limit");
    expect(
      refusal({ ...someone, admin: true, siteSpent: DEFAULT_LIMITS.site, personSpent: MICROS }),
    ).toBeNull();
  });
  it("leaves someone with their own key alone", () => {
    expect(
      refusal({ ...someone, ownKey: true, personSpent: MICROS, siteSpent: 99 * MICROS }),
    ).toBeNull();
  });
  it("stops a paused account, own key or not", () => {
    expect(refusal({ ...someone, paused: true, ownKey: true })).toBe("paused");
  });
  it("lets a session be ended a little over the limit", () => {
    expect(refusal({ ...someone, personSpent: DEFAULT_LIMITS.person, finishing: true })).toBeNull();
    expect(
      refusal({ ...someone, personSpent: DEFAULT_LIMITS.person + TO_FINISH, finishing: true }),
    ).toBe("limit");
  });
  it("has no limits when none are set, and stops at once at zero", () => {
    expect(
      refusal({
        ...someone,
        personLimit: null,
        siteLimit: null,
        personSpent: 99 * MICROS,
        siteSpent: 99 * MICROS,
      }),
    ).toBeNull();
    expect(refusal({ ...someone, personLimit: 0 })).toBe("limit");
  });
});

it("begins days at midnight UTC", () => {
  const late = new Date("2026-12-31T23:59:59.999Z");
  expect(dayOf(late).toISOString()).toBe("2026-12-31T00:00:00.000Z");
  expect(nextDay(late).toISOString()).toBe("2027-01-01T00:00:00.000Z");
});

it("writes money the way people do", () => {
  expect([0, 9_999, 10_000, 500_000, 10 * MICROS].map(dollars)).toEqual([
    "$0",
    "less than $0.01",
    "$0.01",
    "$0.50",
    "$10",
  ]);
});

it("reads the admins from the settings", () => {
  expect(adminsFrom(undefined)).toEqual([]);
  expect(adminsFrom(" Ann@Example.com, bo@example.com ,, nobody")).toEqual([
    "ann@example.com",
    "bo@example.com",
  ]);
});

describe("a pasted key", () => {
  it("is told apart from what isn't one", () => {
    expect(wrongKey(`sk-ant-api03-${"a".repeat(40)}`)).toBeNull();
    expect(wrongKey(`sk-ant-oat01-${"a".repeat(40)}`)).toMatch(/subscription/);
    expect(wrongKey(`sk-ant-admin01-${"a".repeat(40)}`)).toMatch(/admin key/);
    expect(wrongKey("hello")).toMatch(/sk-ant-/);
  });
  it("says what to do when it stops working, and nothing when it wasn't the key", () => {
    expect(keyTrouble("Your credit balance is too low to access the Anthropic API")).toMatch(
      /no credit/,
    );
    expect(
      keyTrouble(
        "You have reached your specified API usage limits. You will regain access on 2027-01-01",
      ),
    ).toMatch(/spend limit/);
    expect(keyTrouble("401 invalid x-api-key")).toMatch(/didn’t accept/);
    expect(keyTrouble("529 overloaded")).toBeNull();
  });
});
