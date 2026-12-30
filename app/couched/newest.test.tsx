import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { keepNewest, nothingToLose } from "./newest";

const reload = vi.fn<() => void>();
let stop: () => void;
let hidden = false;
let onSite = "new-build";
beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  reload.mockClear();
  document.body.innerHTML = "<textarea></textarea>";
  hidden = false;
  onSite = "new-build";
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  vi.stubGlobal("fetch", async () => new Response(onSite));
  stop = keepNewest("old-build", reload);
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});
const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
async function awayAndBack() {
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(5);
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(1);
}

it("loads a newer build as someone comes back, once", async () => {
  await awayAndBack();
  expect(reload).toHaveBeenCalledOnce();
  await awayAndBack();
  await wait(600);
  expect(reload).toHaveBeenCalledOnce();
});

it("leaves the page alone when there is nothing newer, or no telling", async () => {
  for (const answer of ["old-build", "<html>502</html>", ""]) {
    onSite = answer;
    await awayAndBack();
  }
  vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
  await awayAndBack();
  await wait(600);
  expect(reload).not.toHaveBeenCalled();
});

it("waits while the page is being used", async () => {
  for (let n = 0; n < 20; n++) {
    document.dispatchEvent(new Event("pointerdown"));
    await wait(10);
  }
  expect(reload).not.toHaveBeenCalled();
  await wait(31);
  expect(reload).toHaveBeenCalledOnce();
});

it("waits for as long as something is written, and goes on once it isn't", async () => {
  const box = document.querySelector("textarea")!;
  box.value = "How long has";
  await awayAndBack();
  await wait(600);
  expect(reload).not.toHaveBeenCalled();
  box.value = "";
  await wait(5);
  expect(reload).toHaveBeenCalledOnce();
});

it.each([
  ["a card", "<dialog open></dialog>"],
  ["a sheet", '<aside aria-modal="true"></aside>'],
  ["a menu", '<button aria-expanded="true"></button>'],
  ["something kept nowhere else", "<div data-only-here></div>"],
])("counts %s as something to lose", (_, html) => {
  expect(nothingToLose()).toBe(true);
  document.body.innerHTML = html;
  expect(nothingToLose()).toBe(false);
});

it("counts the middle of a long read as something to lose, but not its ends", () => {
  document.body.innerHTML = '<div class="scroll"></div>';
  const el = document.querySelector<HTMLElement>(".scroll")!;
  Object.defineProperties(el, { scrollHeight: { value: 2000 }, clientHeight: { value: 500 } });
  const at = (top: number) => {
    el.scrollTop = top;
    return nothingToLose();
  };
  expect([at(0), at(700), at(1500)]).toEqual([true, false, true]);
});
