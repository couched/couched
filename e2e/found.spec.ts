/** The pages anyone can read, as a search engine gets them: from the server, before any script runs. */
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const SITE = "http://localhost:4280";

test("each public page says what it is, without a script", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url = ""]) => url);
  expect(pages).toHaveLength(19);
  const titles = new Set<string>();
  for (const url of pages) {
    const answer = await request.get(url);
    expect(answer.status(), url).toBe(200);
    const html = await answer.text();
    expect(html.match(/<h1[\s>]/g), url).toHaveLength(1);
    expect(html.match(/<title>/g), url).toHaveLength(1);
    expect(html, url).toContain(`<link rel="canonical" href="${url}"`);
    expect(html, url).toMatch(/<meta name="description" content="[^"]{70,}"/);
    for (const [, facts = ""] of html.matchAll(
      /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs,
    ))
      expect(JSON.parse(facts)).toMatchObject({ "@context": "https://schema.org" });
    expect(html, url).toContain("application/ld+json");
    titles.add(/<title>(.*?)<\/title>/.exec(html)?.[1] ?? "");
  }
  expect(titles.size).toBe(pages.length);
  expect((await request.get(`${SITE}/share.png`)).headers()["content-type"]).toBe("image/png");
});

test("what is somebody's own is never listed, and a page that isn't there says so", async ({
  request,
}) => {
  for (const path of ["/session/x", "/chat/x", "/practice", "/admin"])
    expect(await (await request.get(path)).text(), path).toMatch(/name="robots" content="noindex"/);
  expect((await request.get("/skills/nothing")).status()).toBe(404);
  // An open page asking again is not sent home.
  for (const path of ["/_.data", "/practice.data", "/how-it-works.data", "/admin/data.data"])
    expect((await request.get(path)).status(), path).toBe(200);
  // Nobody has turned search on here.
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
  expect((await request.get("/")).headers()["x-robots-tag"]).toBe("noindex");
});

test("the homepage's box types out patients until someone writes", async ({ page }) => {
  // The tests ask for less motion, and then it stays still.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const example = page.locator(".example.now");
  await expect(example).toHaveText("Who would you like to practise with?");
  // The question stays for twelve seconds first.
  await expect(example).toContainText("A nurse in her thirties", { timeout: 20_000 });
  const box = page.getByLabel("Describe a patient");
  await expect(box).toHaveValue("");
  await box.pressSequentially("A teacher");
  await expect(box).toHaveValue("A teacher");
  await expect(example).toHaveCount(0);
});

test("the homepage leads to the code", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Open source on GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/couched/couched",
  );
});

test("from the homepage to a skill, and on to practising", async ({ page }) => {
  const wrong: string[] = [];
  // Only Chrome and Firefox know this one, and Safari says so each time.
  const known = /"interactive-widget" not recognized/;
  page.on("console", (line) => {
    if (line.type() === "error" && !known.test(line.text())) wrong.push(line.text());
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Skills" }).click();
  await page.getByRole("link", { name: /How to ask a client about suicide/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "How to ask a client about suicide",
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  for (const path of ["/how-it-works", "/privacy"]) {
    await page.goto(path);
    expect((await new AxeBuilder({ page }).analyze()).violations, path).toEqual([]);
  }
  expect(wrong).toEqual([]);
});

test("a page is sent small, and says which styles it needs before anything else", async ({
  request,
}) => {
  for (const kind of ["br", "gzip"]) {
    const page = await request.get("/", { headers: { "accept-encoding": kind } });
    expect(page.headers()["content-encoding"]).toBe(kind);
    expect(page.headers()["link"]).toMatch(/\.css>; rel=preload; as=style/);
    expect(await page.text()).toContain("Practise therapy");
  }
});

test("the homepage doesn't wait for anything when nobody can be signed in", async ({ page }) => {
  await page.route("**/auth/session", () => {});
  await page.goto("/");
  await expect(page.locator(".stage")).toHaveCSS("opacity", "1");
  await expect(page.getByRole("button", { name: "Sign up" })).toBeVisible();
});

test("whoever came to practise a skill gets that skill once they have an account", async ({
  page,
}) => {
  await page.goto("/skills/asking-about-suicide");
  await page.getByRole("link", { name: "Practise this with an AI client" }).click();
  await expect(page.getByRole("heading", { name: /Practise therapy/ })).toBeVisible();
  await page.getByRole("button", { name: "Sign up" }).click();
  await page
    .getByLabel("Email")
    .fill(`found-${Date.now()}-${page.viewportSize()!.width}@example.com`);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Asking about suicide").first()).toBeVisible();
});

test("a page answers whoever only asks whether it is there", async ({ request }) => {
  for (const path of ["/", "/privacy"]) expect((await request.head(path)).status()).toBe(200);
});
