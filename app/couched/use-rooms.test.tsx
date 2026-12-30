import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActionError, api, type PatientFile, type SessionView } from "./api";
import type { Library } from "./use-library";
import { useRooms } from "./use-rooms";

const session = (id: string, more: Partial<SessionView> = {}) =>
  ({ id, patientId: "p1", number: 1, status: "open", ...more }) as SessionView;
/** Answers when told to, so a test can choose the order answers come in. */
function later<T>() {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer };
}
function rooms() {
  const library = {
    patients: { refresh: vi.fn<() => Promise<void>>() },
    scenes: { refresh: vi.fn<() => Promise<void>>() },
    chats: { refresh: vi.fn<() => Promise<void>>() },
  } as unknown as Library;
  const trouble = vi.fn<(words: string) => void>();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter>{children}</MemoryRouter>
  );
  const { result } = renderHook(
    () => ({ ...useRooms(library, trouble), at: useLocation().pathname }),
    { wrapper },
  );
  return { result, library, trouble };
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("opening a session", () => {
  it("shows whatever was asked for last, even when an earlier answer comes later", async () => {
    const [first, second] = [later<SessionView>(), later<SessionView>()];
    vi.spyOn(api, "startSession")
      .mockReturnValueOnce(first.promise as never)
      .mockReturnValueOnce(second.promise as never);
    const { result } = rooms();
    act(() => {
      void result.current.enter("p1");
      void result.current.enter("p2");
    });
    await act(async () => second.answer(session("s2")));
    await act(async () => first.answer(session("s1")));
    expect(result.current.room).toMatchObject({ kind: "session", session: { id: "s2" } });
    expect(result.current.at).toBe("/session/s2");
  });

  it("goes where a patient was left, and starts nothing but a first session", async () => {
    vi.spyOn(api, "patientFile").mockResolvedValue({
      sessions: [
        { id: "s1", number: 1 },
        { id: "s2", number: 2 },
      ],
    } as PatientFile);
    vi.spyOn(api, "getSession").mockImplementation((id) =>
      Promise.resolve(session(id, { status: "ended", number: 2 })),
    );
    const start = vi.spyOn(api, "startSession").mockResolvedValue(session("new") as never);
    const { result } = rooms();
    await act(() => result.current.visit({ id: "p1", sessions: 2 }));
    expect(result.current.at).toBe("/session/s2");
    expect(result.current.room).toMatchObject({ latest: true });
    expect(start).not.toHaveBeenCalled();
    await act(() => result.current.visit({ id: "p2", sessions: 0 }));
    expect(result.current.at).toBe("/session/new");
  });

  it("goes home, and says so, when the address names a session that isn't there", async () => {
    vi.spyOn(api, "getSession").mockRejectedValue(new ActionError("No session.", "not-found"));
    const { result, trouble } = rooms();
    await act(() => result.current.arrive("gone"));
    expect(result.current.room).toBeNull();
    expect(result.current.at).toBe("/");
    expect(trouble).toHaveBeenCalledWith("That session isn’t here any more.");
  });

  it("doesn't let an older session be taken back into", async () => {
    vi.spyOn(api, "getSession").mockResolvedValue(session("s1", { status: "ended" }));
    vi.spyOn(api, "patientFile").mockResolvedValue({
      sessions: [{ number: 1 }, { number: 2 }],
    } as PatientFile);
    const { result } = rooms();
    await act(() => result.current.arrive("s1"));
    expect(result.current.room).toMatchObject({ kind: "session", latest: false });
  });
});

it("going home from practice brings the list of scenes up to date", async () => {
  const { result, library } = rooms();
  act(() => result.current.practise(null));
  expect(result.current.at).toBe("/practice");
  act(() => result.current.close());
  expect(result.current.room).toBeNull();
  await waitFor(() => expect(library.scenes.refresh).toHaveBeenCalled());
});
