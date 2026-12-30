import { describe, expect, it } from "vitest";

import { CLOCK_NOTES, REPLIES_PER_SESSION, tick } from "./clock.js";

/** Minutes and events for a run of replies, with risk being talked about from one reply to another. */
function run(replies: number, risk: (reply: number) => boolean) {
  let minutes = 0;
  return Array.from({ length: replies }, (_, n) => {
    const reading = tick(minutes, { riskTalk: risk(n + 1) });
    minutes = reading.minutes;
    return reading;
  });
}

describe("tick", () => {
  it("ends an ordinary session on time", () => {
    const readings = run(REPLIES_PER_SESSION, () => false);
    expect(readings.at(-1)).toEqual({ minutes: 50, event: "time-up" });
    expect(readings.filter((r) => r.event).map((r) => r.event)).toEqual([
      "fifteen-left",
      "five-left",
      "time-up",
    ]);
  });

  it("says how many replies are left as it is", () => {
    const events = run(REPLIES_PER_SESSION, () => false).map((r) => r.event);
    expect(events.indexOf("time-up") - events.indexOf("fifteen-left")).toBe(4);
    expect(CLOCK_NOTES["fifteen-left"]).toContain("four more replies");
  });

  it("says nothing more about time once they keep talking", () => {
    expect(tick(50, { noLimit: true })).toEqual({ minutes: 54, event: null });
    expect(tick(74, { noLimit: true }).event).toBeNull();
  });

  it("runs over while risk is talked about, and closes once it isn't", () => {
    const readings = run(REPLIES_PER_SESSION + 3, (n) => n < REPLIES_PER_SESSION + 3);
    expect(readings.slice(-4).map((r) => r.event)).toEqual(["running-over", null, null, "time-up"]);
  });

  it("never ends while they have a way in mind and nothing agreed", () => {
    let minutes = 0;
    const events = Array.from({ length: REPLIES_PER_SESSION + 12 }, () => {
      const reading = tick(minutes, { riskTalk: true, unsettled: true });
      minutes = reading.minutes;
      return reading.event;
    });
    expect(events).not.toContain("time-up");
    expect(tick(minutes, { riskTalk: false }).event).toBe("time-up");
  });

  it("closes in the end, whatever is being talked about", () => {
    const readings = run(REPLIES_PER_SESSION + 6, () => true);
    expect(readings.at(-1)?.event).toBe("time-up");
    expect(readings.filter((r) => r.event === "time-up")).toHaveLength(1);
  });
});
