import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { api, type PatientSummary } from "./api";
import { useLibrary } from "./use-library";

const patient = (id: string) => ({ id, name: id }) as PatientSummary;
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("reads their patients, keeps the latest answer, and says when it couldn't", async () => {
  const list = vi.spyOn(api, "listPatients");
  const { result } = renderHook(() => useLibrary());
  expect(result.current.patients.items).toBeNull();

  list.mockResolvedValueOnce({ patients: [patient("a"), patient("b")] });
  await act(() => result.current.patients.refresh());
  expect(result.current.patients.items?.map(({ id }) => id)).toEqual(["a", "b"]);

  act(() => result.current.patients.without("a"));
  expect(result.current.patients.items?.map(({ id }) => id)).toEqual(["b"]);

  list.mockRejectedValueOnce(new Error("offline"));
  await act(() => result.current.patients.refresh());
  expect(result.current.patients).toMatchObject({ failed: true, items: [patient("b")] });
});

it("drops an answer that comes after a newer one", async () => {
  let first!: (value: { patients: PatientSummary[] }) => void;
  vi.spyOn(api, "listPatients")
    .mockReturnValueOnce(new Promise((resolve) => (first = resolve)))
    .mockResolvedValueOnce({ patients: [patient("new")] });
  const { result } = renderHook(() => useLibrary());
  let slow!: Promise<void>;
  act(() => {
    slow = result.current.patients.refresh();
  });
  await act(() => result.current.patients.refresh());
  await act(async () => {
    first({ patients: [patient("old")] });
    await slow;
  });
  expect(result.current.patients.items?.map(({ id }) => id)).toEqual(["new"]);
});
