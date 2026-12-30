/** Small screens, a phone held sideways, and one with its keyboard open. */
import { expect, type Page, test } from "@playwright/test";

test.skip(({ isMobile }) => !isMobile, "These are about phones.");

async function inSession(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByLabel("Email").fill(`e2e-${crypto.randomUUID()}@example.com`);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: /Random patient/ }).click();
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page).toHaveURL(/\/session\//);
  for (const [n, words] of ["Hi. What brings you here?", "How long has it been?"].entries()) {
    await page.locator("#say").fill(words);
    await page.locator("#say").press("Enter");
    await expect(page.locator(".pt")).toHaveCount(n + 1);
  }
}
/** What sticks out at the side, or can only be reached by scrolling sideways. */
const outside = (page: Page) =>
  page.evaluate(() => {
    const wide = document.documentElement.clientWidth;
    return [...document.querySelectorAll("button, a, input, textarea, h1, h2, p")]
      .filter((el) => el.checkVisibility() && !el.closest(".sug, .look, .beside:not(.open)"))
      .filter((el) => {
        const { left, right, width } = el.getBoundingClientRect();
        return width > 1 && (right > wide + 1 || left < -1);
      })
      .map((el) => el.textContent);
  });

test("nothing sticks out, down to the narrowest", async ({ page }) => {
  const narrowest = { width: 280, height: 653 };
  await page.setViewportSize(narrowest);
  await page.goto("/");
  for (const width of [320, narrowest.width]) {
    await page.setViewportSize({ ...narrowest, width });
    expect(await outside(page)).toEqual([]);
    // Nor out of the box they are in.
    const box = (await page.locator(".describe").boundingBox())!;
    const first = (await page.getByRole("button", { name: "Random patient" }).boundingBox())!;
    expect(first.x).toBeGreaterThan(box.x);
  }
  await inSession(page);
  for (const width of [280, 320, 360, 393, 430]) {
    await page.setViewportSize({ ...narrowest, width });
    expect(await outside(page)).toEqual([]);
  }
});

test("with the keyboard open, what they said last is still there to answer", async ({ page }) => {
  await inSession(page);
  const { width, height } = page.viewportSize()!;
  await page.locator("#say").tap();
  await page.setViewportSize({ width, height: Math.round(height * 0.5) });
  await expect(page.locator(".pt").last()).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#say")).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".bar")).toBeHidden();
  await page.setViewportSize({ width, height });
  await expect(page.locator(".bar")).toBeVisible();
});

test("a keyboard laid over the page, as on an iPhone, doesn't cover the box", async ({ page }) => {
  await inSession(page);
  await page.locator("#say").tap();
  const left = await page.evaluate(() => {
    const seen = window.visualViewport!;
    const height = Math.round(window.innerHeight * 0.55);
    Object.defineProperty(seen, "height", { configurable: true, value: height });
    seen.dispatchEvent(new Event("resize"));
    return height;
  });
  const bottom = () =>
    page.locator("#say").evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
  await expect.poll(bottom).toBeLessThanOrEqual(left);
  await expect(page.locator(".pt").last()).toBeInViewport({ ratio: 1 });
});

test("held sideways, there is room to read, and every menu can be reached", async ({ page }) => {
  await inSession(page);
  await page.setViewportSize({ width: 734, height: 343 });
  const tall = () => page.locator(".panel-chat .scroll").evaluate((el) => el.clientHeight);
  await expect.poll(tall).toBeGreaterThan(120);
  // Still in the box, with no keyboard: the way home stays.
  await expect(page.getByRole("button", { name: "Home" })).toBeVisible();
  await page.getByRole("button", { name: /^Account/ }).tap();
  await page.getByRole("button", { name: "Log out" }).tap();
  await expect(page.getByRole("button", { name: "Sign up" })).toBeVisible();
});

test("no box makes an iPhone zoom in", async ({ page }) => {
  await inSession(page);
  await page.getByRole("button", { name: "Full profile" }).tap();
  await page.getByRole("button", { name: /^Edit/ }).first().tap();
  const small = await page
    .locator("input:not([type=range]), textarea, select")
    .evaluateAll((boxes) =>
      boxes.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.id),
    );
  expect(small).toEqual([]);
});

/** A finger put down on something and moved up, then down again. */
async function drag(page: Page, on: string, by: number) {
  const { x, y, width, height } = (await page.locator(on).boundingBox())!;
  const finger = await page.context().newCDPSession(page);
  const at = (moved: number) => ({ x: x + width / 2, y: y + height / 2 + moved });
  await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
  for (let step = 1; step <= 10; step++)
    await finger.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [at((by * step) / 10)],
    });
  await finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("with the keyboard open, a finger on a form still moves the page", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome can be given a finger that moves.");
  const { width } = page.viewportSize()!;
  await page.goto("/");
  await page.getByRole("button", { name: "Contact" }).tap();
  await page.locator(".letter-paper textarea").tap();
  await page.setViewportSize({ width, height: 420 });
  const letter = () => page.locator("dialog.contact").evaluate((el) => el.scrollTop);
  await drag(page, ".letter-paper textarea", -120);
  await expect.poll(letter).toBeGreaterThan(40);
  await drag(page, ".letter-paper textarea", 160);
  await expect.poll(letter).toBe(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole("button", { name: "Close" }).tap();

  await page.getByRole("button", { name: "Sign up" }).tap();
  await page.getByLabel("Email").tap();
  await drag(page, "#d-email", -120);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(60);
});

test("with the keyboard open, what was said before can be read again", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chrome can be given a finger that moves.");
  await inSession(page);
  await page.locator("#say").tap();
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 380 });
  const list = page.locator(".panel-chat .scroll");
  const before = await list.evaluate((el) => (el.scrollTop = el.scrollHeight) && el.scrollTop);
  expect(before).toBeGreaterThan(20);
  await drag(page, ".panel-chat .scroll", 120);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeLessThan(before);
  await expect(page.locator("#say")).toBeFocused();
});
