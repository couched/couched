import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { api, type ReplyFeedback, type SessionView } from "./api";
import { useSession } from "./use-session";

const SESSION = {
  id: "s1",
  patientId: "p1",
  status: "open",
  walkedOut: false,
  stopped: false,
  phase: "talk",
  turns: [
    { idx: 0, speaker: "note", text: "First session." },
    { idx: 1, speaker: "therapist", text: "Hi Ruth." },
    { idx: 2, speaker: "patient", text: "Hello." },
  ],
  evaluations: [],
} as unknown as SessionView;
const FEEDBACK = { turnIdx: 1 } as ReplyFeedback;

function session() {
  const outside = {
    onWords: vi.fn<(words: string) => void>(),
    onAside: vi.fn<(said: string, answer: string) => void>(),
    onChanged: vi.fn<() => void>(),
  };
  const { result } = renderHook(() => useSession(SESSION, outside));
  return { result, outside };
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("taking a reply back gives the words back to the box", async () => {
  const back = { ...SESSION, turns: SESSION.turns.slice(0, 1) };
  vi.spyOn(api, "takeBack").mockResolvedValue({ text: "Hi Ruth.", session: back });
  const { result, outside } = session();
  await act(() => result.current.takeBack(1));
  expect(result.current.session.turns).toHaveLength(1);
  expect(outside.onWords).toHaveBeenCalledWith("Hi Ruth.");
  expect(result.current).toMatchObject({ busy: false, error: null });
});

it("says why when a reply can't be taken back, and leaves the session as it was", async () => {
  vi.spyOn(api, "takeBack").mockRejectedValue(new Error("You can only take back your latest."));
  const { result, outside } = session();
  await act(() => result.current.takeBack(1));
  expect(result.current.session).toEqual(SESSION);
  expect(result.current.error).toBe("You can only take back your latest.");
  expect(outside.onWords).not.toHaveBeenCalled();
});

it("keeps feedback on a reply that is still there, and drops it for one taken back meanwhile", () => {
  const { result } = session();
  act(() => result.current.evaluated(1, "Hi Ruth.", () => FEEDBACK));
  expect(result.current.session.evaluations).toEqual([FEEDBACK]);
  act(() => result.current.evaluated(1, "Something else.", () => ({ ...FEEDBACK, turnIdx: 9 })));
  expect(result.current.session.evaluations).toEqual([FEEDBACK]);
  act(() => result.current.evaluated(1, "Hi Ruth.", () => null));
  expect(result.current.session.evaluations).toEqual([]);
});

const ANSWERED = {
  therapistIdx: 3,
  events: [],
  phase: "talk",
  walkedOut: false,
  minutes: 8,
  clock: "",
};

it("ends the session once the reply on its way has come, and shows both", async () => {
  let reply!: (step: never) => void;
  vi.spyOn(api, "send").mockReturnValue(new Promise((resolve) => (reply = resolve)));
  const end = vi
    .spyOn(api, "endSession")
    .mockResolvedValue({ ...ANSWERED, therapistIdx: null, phase: "ended" });
  const { result } = session();
  let both!: Promise<unknown>;
  act(() => {
    both = Promise.all([result.current.send("How are you?"), result.current.end()]);
  });
  await act(async () => Promise.resolve());
  expect(end).not.toHaveBeenCalled();
  await act(async () => {
    reply({ ...ANSWERED, events: [{ kind: "patient", text: "Tired.", nonverbal: null }] } as never);
    await both;
  });
  expect(result.current.session.turns.map((turn) => turn.text)).toContain("Tired.");
  expect(result.current.session.status).toBe("ended");
});

it("doesn't end a session that the reply has ended", async () => {
  const end = vi.spyOn(api, "endSession");
  vi.spyOn(api, "send").mockResolvedValue({ ...ANSWERED, phase: "ended" });
  const { result } = session();
  await act(async () => {
    await Promise.all([result.current.send("Bye."), result.current.end()]);
  });
  expect(result.current).toMatchObject({ busy: false, error: null });
  expect(end).not.toHaveBeenCalled();
});

it("changes them only after other words have been said instead, and gives the words back when that fails", async () => {
  let refuse!: (why: Error) => void;
  vi.spyOn(api, "sayInstead").mockReturnValue(new Promise((_, reject) => (refuse = reject)));
  const change = vi.spyOn(api, "change").mockResolvedValue({} as never);
  vi.spyOn(api, "getSession").mockResolvedValue(SESSION);
  const { result, outside } = session();
  let both!: Promise<unknown>;
  act(() => {
    both = Promise.all([
      result.current.sayInstead(1, "What was that like?"),
      result.current.change("more guarded"),
    ]);
  });
  await act(async () => Promise.resolve());
  expect(change).not.toHaveBeenCalled();
  await act(async () => {
    refuse(new Error("No."));
    await both;
  });
  expect(outside.onWords).toHaveBeenCalledWith("What was that like?");
  expect(change).toHaveBeenCalledOnce();
  expect(result.current.session).toEqual(SESSION);
});

it("changes the patient once the reply on its way has come", async () => {
  let reply!: (step: never) => void;
  vi.spyOn(api, "send").mockReturnValue(new Promise((resolve) => (reply = resolve)));
  const change = vi.spyOn(api, "change").mockResolvedValue({} as never);
  vi.spyOn(api, "getSession").mockResolvedValue(SESSION);
  const { result } = session();
  let sending!: Promise<void>;
  let changing!: Promise<string | null>;
  act(() => {
    sending = result.current.send("How are you?");
    changing = result.current.change("more guarded");
  });
  expect(change).not.toHaveBeenCalled();
  await act(async () => {
    reply({ lines: [], events: [], session: SESSION } as never);
    await sending;
    await changing;
  });
  expect(change).toHaveBeenCalledWith("p1", "more guarded");
});
