/** A page that was open when a new version came. */
import { expect, type Page, test } from "@playwright/test";

const comeBack = (page: Page) =>
  page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));

test("a page knows which build it is, and the server says the same", async ({ page }) => {
  await page.goto("/");
  const mine = await page.evaluate<string>("window.__reactRouterManifest.version");
  const answer = await page.request.get("/version");
  expect(answer.headers()["cache-control"]).toContain("no-store");
  expect(await answer.text()).toBe(mine);
});

test("a page left open takes the new version by itself, but never over something written", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByLabel("Email").fill(`e2e-${crypto.randomUUID()}@example.com`);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: /Random patient/ }).click();
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page).toHaveURL(/\/session\//);
  await page.locator("#say").fill("Hi. What brings you here?");
  await page.locator("#say").press("Enter");
  await expect(page.locator(".pt")).toHaveCount(1);
  await expect(page.locator(".pt")).toContainText("I'm just not sleeping.");

  let loads = 0;
  page.on("load", () => loads++);
  await page.route("**/version", (route) => route.fulfill({ body: "another-build" }));
  await page.locator("#say").fill("How long");
  const asked = page.waitForResponse("**/version");
  await comeBack(page);
  await asked;
  await page.waitForTimeout(500);
  expect(loads).toBe(0);
  await expect(page.locator("#say")).toHaveValue("How long");

  await page.locator("#say").fill("");
  await comeBack(page);
  await expect.poll(() => loads).toBe(1);
  await expect(page.locator(".pt")).toContainText("I'm just not sleeping.");
  // It still says there is another build, but once is enough.
  await comeBack(page);
  await page.waitForTimeout(500);
  expect(loads).toBe(1);
});
