/** What someone does here, from the homepage to deleting their account. */
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const PASSWORD = "a long enough password";
/** Signed in, at home. The homepage says it too, but only in its box and for the eye. */
const atHome = (page: Page) =>
  page.getByRole("paragraph").filter({ hasText: "Who would you like to practise with?" });
const someone = () => `e2e-${crypto.randomUUID()}@example.com`;

async function signUp(page: Page, email = someone()) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(atHome(page)).toBeVisible();
  return email;
}
const patientSays = (page: Page) => page.locator(".pt");
/** On a phone the panel beside the conversation opens over it. */
async function openPanel(page: Page, name: string) {
  const opener = page.getByRole("button", { name, exact: true });
  if (await opener.isVisible()) await opener.click();
}
async function noAxeProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`,
    ),
  ).toEqual([]);
}
async function inSession(page: Page) {
  await page.getByRole("button", { name: /Random patient/ }).click();
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page).toHaveURL(/\/session\//);
}
async function say(page: Page, words: string) {
  const before = await patientSays(page).count();
  await page.locator("#say").fill(words);
  await page.locator("#say").press("Enter");
  await expect(patientSays(page)).toHaveCount(before + 1);
}

test("a whole session: say something, take it back, end it, get feedback", async ({ page }) => {
  await signUp(page);
  await inSession(page);
  await say(page, "Hi. What brings you here?");
  await say(page, "That sounds hard.");

  await page.getByRole("button", { name: "Take back" }).last().click();
  await expect(page.locator("#say")).toHaveValue("That sounds hard.");
  await expect(patientSays(page)).toHaveCount(1);

  await page.getByRole("button", { name: "Evaluate" }).first().click();
  // On a phone it lies over the page, so nothing may show through it.
  await expect(page.locator(".eval")).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.getByLabel("What did you want to do here?").fill("Help them settle in");
  await page.getByRole("button", { name: "See the evaluation" }).click();
  // Every usual point of view at once, all of it readable without opening anything.
  await expect(page.locator(".eval-view")).toHaveCount(5);
  await expect(page.getByText("What you wanted: “Help them settle in”")).toBeVisible();
  await expect(page.getByText("Alternative response:")).toHaveCount(5);
  await page.locator(".eval").getByText("Where this comes from").click();
  await expect(page.getByRole("link", { name: "Read the scale" })).toBeVisible();
  // What a rating got wrong goes to the Coach, who answers beside it.
  await page.getByRole("button", { name: "Disagree", exact: true }).first().click();
  await page.getByLabel("What did it get wrong?").fill("I slowed down on purpose");
  await noAxeProblems(page);
  await page.getByRole("button", { name: "Take it to the Coach" }).click();
  await expect(page.getByText(/I disagree with the .* I slowed down on purpose/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".eval-view")).toHaveCount(0);

  await page.getByRole("button", { name: "End session" }).click();
  await page.getByRole("button", { name: "End it" }).click();
  await page.getByRole("button", { name: "Feedback on the whole session" }).click();
  await expect(page.getByRole("heading", { name: /Practise next/ })).toBeVisible();

  // It's all still there after a reload, from the address alone.
  await page.reload();
  await expect(page.locator(".bubble", { hasText: "Hi. What brings you here?" })).toBeVisible();
});

test("what could I say: a line from each point of view, into the box and no further", async ({
  page,
}) => {
  await signUp(page);
  await inSession(page);
  await say(page, "Hi. What brings you here?");
  await page.getByRole("button", { name: "What could I say?" }).click();
  await expect(page.locator(".could-say li")).toHaveCount(5);
  await noAxeProblems(page);
  // The lines are still there after a reload.
  await page.reload();
  await expect(patientSays(page)).toHaveCount(1);
  await openPanel(page, "Coach");
  // Anywhere on the card will do.
  await page.locator(".could-say li", { hasText: "(DBT)" }).click({ position: { x: 24, y: 60 } });
  await expect(page.locator("#say")).toHaveValue("What has that been like? (DBT)");
  await expect(page.locator("#say")).toBeFocused();
  await expect(patientSays(page)).toHaveCount(1);
});

test("a change asked of the Coach can be looked at from the answer, with the Coach still open", async ({
  page,
}) => {
  await signUp(page);
  await inSession(page);
  await say(page, "What brings you here?");
  await openPanel(page, "Coach");
  const coach = page.locator(".coach-notes");
  const asked = page.getByRole("textbox", { name: "Ask your coach" });
  await asked.fill("Make her more guarded");
  await asked.press("Enter");
  // On a phone the Coach covers the room, so a click there would not get through.
  const look = coach.getByRole("button", { name: "What changed" });
  const card = page.locator(".what-changed");
  // Closing the card leaves the Coach as it was.
  for (const close of [
    () => card.getByRole("button", { name: "Close" }).click(),
    () => page.keyboard.press("Escape"),
  ]) {
    await look.click();
    await expect(card.locator("ins").first()).toContainText("Says as little as she can.");
    await close();
    await expect(card).toBeHidden();
    await expect(look).toBeVisible();
  }
  // And the line in the room, there without a reload.
  await expect(page.locator(".room-note", { hasText: "more guarded" })).toHaveCount(1);
});

test("the full profile opens beside their name, secrets behind one more click, and can be rewritten", async ({
  page,
}) => {
  await signUp(page);
  await inSession(page);
  await say(page, "What brings you here?");
  await page.getByRole("button", { name: "Full profile" }).click();
  const card = page.getByRole("dialog");
  await expect(card.getByText("Defence mechanisms")).toBeVisible();
  await expect(card.getByText("Deeper/hidden issues")).toBeHidden();
  await card.getByText(/may not have told you/).click();
  await expect(card.getByText("Deeper/hidden issues")).toBeVisible();
  await card.getByRole("button", { name: "Edit" }).click();
  await card.getByLabel("Personality").fill("Loud, and sorry about it.");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("Loud, and sorry about it.")).toBeVisible();
  await expect(card.getByRole("status")).toContainText("next reply");
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await expect(page.locator("#say")).toBeVisible();
  await expect(page.getByText(/^You changed \w+’s profile: personality\./)).toBeVisible();
  await page.getByRole("button", { name: "What changed" }).click();
  await expect(card.locator("ins")).toContainText("Loud, and sorry about it.");
  await expect(card.locator("del").first()).toBeVisible();
  await page.keyboard.press("Escape");

  // A second change: each line opens its own, and nothing about the other.
  await page.getByRole("button", { name: "Full profile" }).click();
  await card.getByRole("button", { name: "Edit" }).click();
  await card.getByLabel("Attachment style").fill("Keeps everyone close.");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("Keeps everyone close.")).toBeVisible();
  await page.keyboard.press("Escape");
  const lines = page.getByRole("button", { name: "What changed" });
  await expect(lines).toHaveCount(2);
  for (const [n, part] of ["Personality", "Attachment style"].entries()) {
    await lines.nth(n).click();
    await expect(card.locator("figcaption b")).toHaveText([part]);
    await expect(card.getByText("Earlier changes")).toHaveCount(0);
    await page.keyboard.press("Escape");
  }

  // What was said goes, the changes stay: also when the page is opened again.
  await expect(page.getByText(/Your change stays/)).toHaveCount(1);
  await page.getByRole("button", { name: "Take back" }).click();
  await expect(patientSays(page)).toHaveCount(0);
  await expect(lines).toHaveCount(2);
  await page.reload();
  await expect(lines).toHaveCount(2);
  await lines.first().click();
  await expect(card.locator("ins")).toContainText("Loud, and sorry about it.");
});

test("a new reply is said letter by letter, and is there at once when it's read again", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const lettersToCome = () =>
    page.evaluate(() =>
      [...(CSS.highlights.get("to-come") ?? [])].reduce(
        (sum, range) => sum + range.endOffset - range.startOffset,
        0,
      ),
    );
  await signUp(page);
  await inSession(page);
  await say(page, "Hi, come in.");
  const early = await lettersToCome();
  expect(early).toBeGreaterThan(0);
  await expect.poll(lettersToCome).toBeLessThan(early);
  await expect.poll(lettersToCome).toBe(0);
  await page.reload();
  await expect(patientSays(page)).toHaveCount(1);
  expect(await lettersToCome()).toBe(0);
});

test("asking the Coach is kept as a chat, and Back goes back", async ({ page }) => {
  await signUp(page);
  await page.locator("#say").fill("How does a session work?");
  await page.locator("#say").press("Enter");
  await expect(page).toHaveURL(/\/chat\//);
  const chat = page.url();
  await page.getByRole("button", { name: "New chat" }).first().click();
  await expect(page).not.toHaveURL(/\/chat\//);
  // Home is there in a chat, as in a session, and not at home itself.
  await expect(page.getByRole("button", { name: "Home", exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(chat);
  await expect(page.locator(".msg-me").getByText("How does a session work?")).toBeVisible();
});

test("Home goes home, like the logo, also when a chat was open before the session", async ({
  page,
}) => {
  await signUp(page);
  await page.locator("#say").fill("How does a session work?");
  await page.locator("#say").press("Enter");
  await expect(page).toHaveURL(/\/chat\//);
  await openPanel(page, "Your patients, chats and practice");
  await page.getByRole("button", { name: "Practise a skill" }).first().click();
  await expect(page).toHaveURL(/\/practice/);
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(atHome(page)).toBeVisible();
});

test("the open lists hide the chat behind them, also just after a patient is made", async ({
  page,
}) => {
  await signUp(page);
  await page.getByRole("button", { name: /Random patient/ }).click();
  await expect(page.getByRole("button", { name: "Start session" })).toBeVisible();
  await expect(page.locator(".page")).toHaveClass(/\blit\b/);
  // On a computer they are beside it, and the patient's colours glow through.
  test.skip((page.viewportSize()?.width ?? 0) > 1000, "Only where they lie over the chat");
  await openPanel(page, "Your patients, chats and practice");
  const panel = page.locator(".home-panel");
  await expect(panel).toHaveCSS("background-color", /^rgb\(/);
  await panel.getByRole("button", { name: "Close" }).click();

  // One list alone can be closed as well.
  for (const made of [2, 3, 4]) {
    await page
      .getByRole("button", { name: /Random patient/ })
      .first()
      .click();
    await expect(page.getByRole("button", { name: "Start session" })).toHaveCount(made);
  }
  await openPanel(page, "Your patients, chats and practice");
  await panel.getByRole("button", { name: "See all" }).click();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();
});

test("deleting everything in a list: asked first, and the other lists stay", async ({ page }) => {
  await signUp(page);
  for (const made of [1, 2]) {
    await page
      .getByRole("button", { name: /Random patient/ })
      .first()
      .click();
    await expect(page.getByRole("button", { name: "Start session" })).toHaveCount(made);
  }
  await page.locator("#say").fill("How does a session work?");
  await page.locator("#say").press("Enter");
  await expect(page).toHaveURL(/\/chat\//);
  await openPanel(page, "Your patients, chats and practice");
  await expect(page.locator(".pat-name")).toHaveCount(2);
  // One chat has a bin of its own.
  await expect(page.getByRole("button", { name: "Delete all chats" })).toHaveCount(0);

  const bin = page.getByRole("button", { name: "Delete all patients" });
  await bin.click();
  await expect(page.getByText(/^Delete all 2 patients\?/)).toBeVisible();
  await noAxeProblems(page);
  await page.getByRole("button", { name: "Keep" }).click();
  await expect(page.locator(".pat-name")).toHaveCount(2);
  await bin.click();
  await page.getByRole("button", { name: "Delete all", exact: true }).click();
  await expect(page.getByText("No one yet. Create a patient and they’ll be here.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start session" })).toHaveCount(0);
  await expect(page.locator(".kept-name")).toHaveCount(1);
  await page.reload();
  await openPanel(page, "Your patients, chats and practice");
  await expect(page.locator(".kept-name")).toHaveCount(1);
  await expect(page.locator(".pat-name")).toHaveCount(0);
});

test("when time is up you can say goodbye, or keep talking for as long as you like", async ({
  page,
}) => {
  await signUp(page);
  await inSession(page);
  const keep = page.getByRole("button", { name: "Keep talking" });
  for (let n = 1; n <= 13; n++) {
    await expect(keep).toHaveCount(0);
    await say(page, `Tell me a little more about ${n}.`);
  }
  await expect(
    page.getByText(/^About fifteen minutes left, around four more replies/),
  ).toBeVisible();
  await expect(page.getByText("That's time. Say goodbye, or keep talking.")).toBeVisible();
  await expect(page.locator("#say")).toHaveAttribute("placeholder", /^Say goodbye to/);
  await noAxeProblems(page);
  await keep.click();
  await expect(page.getByText(/^You keep talking\./)).toBeVisible();
  await expect(keep).toHaveCount(0);
  await say(page, "Tell me about the mornings.");
  await say(page, "And the weekends.");
  await expect(page.locator("#say")).toHaveAttribute("placeholder", /^Reply to/);
  // Still so after a reload.
  await page.reload();
  await expect(patientSays(page)).toHaveCount(15);
  await say(page, "And your sister.");
  await say(page, "Take care, see you next week.");
  await expect(page.getByRole("button", { name: /^Next session with/ })).toBeVisible();
});

test("deleting a patient in words: asked once, and yes does it", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Random patient/ }).click();
  await expect(page.getByRole("button", { name: "Start session" })).toBeVisible();
  const type = async (words: string) => {
    await page.locator("#say").fill(words);
    await page.locator("#say").press("Enter");
  };
  const question = page.getByText("Delete Ruth Calloway?");
  await type("remove ruth");
  await expect(question).toHaveCount(1);
  await type("no, keep her");
  await expect(page.getByText("Kept Ruth.")).toBeVisible();
  await type("remove ruth");
  await expect(question).toHaveCount(2);
  await type("yes");
  await expect(page.getByText("Deleted Ruth Calloway.")).toBeVisible();
  await expect(question).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Start session" })).toHaveCount(0);
});

test("a click on a patient opens their latest session, and deleting is in there", async ({
  page,
}) => {
  await signUp(page);
  await inSession(page);
  await say(page, "Hi.");
  await page.getByRole("button", { name: "End session" }).click();
  await page.getByRole("button", { name: "End it" }).click();
  await page.getByRole("button", { name: /^Next session with/ }).click();
  await expect(page.getByText("Read last session")).toBeVisible();
  const second = page.url();

  const visit = async () => {
    // Already there after a session is deleted.
    const home = page.getByRole("button", { name: "Home", exact: true });
    if (await home.isVisible()) await home.click();
    await expect(atHome(page)).toBeVisible();
    const opener = page.getByRole("button", { name: "Your patients, chats and practice" });
    if (await opener.isVisible()) await opener.click();
    await page.locator(".pat-name").click();
  };
  await visit();
  await expect(page).toHaveURL(second);
  const more = page.getByRole("button", { name: /^More about/ });
  await more.click();
  await noAxeProblems(page);
  await page.getByRole("button", { name: "Session 1" }).click();
  await expect(page).not.toHaveURL(second);
  await expect(page.locator(".bubble", { hasText: "Hi." })).toBeVisible();
  // The second one remembers the first, so only the second can go on its own.
  await more.click();
  await expect(page.getByRole("button", { name: /and all sessions$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete this session" })).toHaveCount(0);
  await page.getByRole("button", { name: "Session 2" }).click();
  await expect(page).toHaveURL(second);

  // What happened in between is only for who looks for it.
  await expect(page.getByText(/mock papers/)).toHaveCount(0);
  await page.getByRole("button", { name: "Full profile" }).click();
  await expect(page.getByText(/mock papers/)).toBeHidden();
  await page.getByText(/may not have told you/).click();
  await expect(page.getByText("Before session 2")).toBeVisible();
  await expect(page.getByText(/mock papers/)).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await more.click();
  await page.getByRole("button", { name: "Delete this session" }).click();
  await page.getByRole("button", { name: "Keep", exact: true }).click();
  await page.getByRole("button", { name: "Delete this session" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText(/^Deleted session 2 with/)).toBeVisible();

  await visit();
  await expect(page.locator(".bubble", { hasText: "Hi." })).toBeVisible();
  await more.click();
  await page.getByRole("button", { name: /and all sessions$/ }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText(/^Deleted Ruth Calloway/)).toBeVisible();
  await expect(page.locator(".pat-name")).toHaveCount(0);
});

test("a patient who is insulted walks out and never comes back, unless it is taken back", async ({
  page,
}) => {
  await signUp(page);
  await inSession(page);
  await say(page, "Hi.");
  await say(page, "That's pathetic.");
  await say(page, "You are pathetic.");
  await expect(page.getByText("Ruth gets up and leaves.")).toBeVisible();
  await expect(page.locator("#say")).toHaveCount(0);

  await page.getByRole("button", { name: /^Next session with/ }).click();
  await expect(page.getByText(/Ruth doesn’t come, and has stopped therapy/)).toBeInViewport();
  await expect(page.getByRole("button", { name: /^Next session with/ })).toHaveCount(0);
  await expect(page.getByText("Take back a reply to try again with Ruth.")).toBeVisible();
  // What it was that lost them comes first in the feedback.
  await page
    .getByRole("button", { name: /feedback/i })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Ruth didn’t come back" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Risk: too early to say" })).toBeVisible();
  await noAxeProblems(page);

  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(atHome(page)).toBeVisible();
  await openPanel(page, "Your patients, chats and practice");
  await expect(page.getByText("Stopped coming")).toBeVisible();
  await page.locator(".pat-name").click();

  // Asked once more, as the ending goes with it.
  await page.getByRole("button", { name: "Take back" }).last().click();
  await page.getByRole("button", { name: "Take back" }).last().click();
  await expect(page.locator("#say")).toHaveValue("You are pathetic.");
  await expect(page.getByText(/has stopped therapy/)).toHaveCount(0);
});

test("the backdrop glows on the homepage, and there are dots once you're in, unless you choose it", async ({
  page,
}) => {
  const glow = page.locator(".glow");
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign up" })).toBeVisible();
  await expect(glow).toBeVisible();
  await expect(glow).toHaveCSS("opacity", "1");
  await signUp(page);
  const dots = /22px/;
  await expect(glow).toHaveCSS("background-size", dots);
  await page.getByRole("button", { name: /look/i }).click();
  await page.getByRole("button", { name: "Glow", exact: true }).click();
  await expect(glow).not.toHaveCSS("background-size", dots);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("button", { name: "Dots" })).toHaveAttribute("aria-pressed", "true");
  await expect(glow).toHaveCSS("background-size", dots);
});

test("refreshing while signed in never shows the homepage first", async ({ page }) => {
  await signUp(page);
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route("**/_agent-native/auth/session", async (route) => {
    await held;
    await route.continue();
  });
  const asked = page.waitForRequest("**/_agent-native/auth/session");
  await page.reload();
  await asked;
  // It isn't known yet who is looking: neither the homepage nor its buttons and glow.
  for (const part of [".stage", ".bar .right", ".glow"])
    await expect(page.locator(part)).toHaveCSS("opacity", "0");
  answer();
  await expect(atHome(page)).toBeVisible();
});

test("an ended session can be reopened, once there are none after it", async ({ page }) => {
  await signUp(page);
  await inSession(page);
  await say(page, "Hi.");
  const end = async () => {
    await page.getByRole("button", { name: "End session" }).click();
    await page.getByRole("button", { name: "End it" }).click();
  };
  const reopen = page.getByRole("button", { name: "Reopen session" });
  // With a last word, which comes back into the box when it's undone.
  await page.getByRole("button", { name: "End session" }).click();
  await expect(page.getByRole("button", { name: "End it" })).toBeVisible();
  await page.locator("#say").fill("Take care, Ruth.");
  // It can still be ended without saying it.
  await expect(page.getByRole("button", { name: "End it" })).toBeVisible();
  await noAxeProblems(page);
  await page.getByRole("button", { name: "Keep going" }).click();
  await expect(page.locator("#say")).toHaveValue("Take care, Ruth.");
  await page.getByRole("button", { name: "End session" }).click();
  await page.getByRole("button", { name: "Say it and end" }).click();
  await expect(page.locator(".bubble", { hasText: "Take care, Ruth." })).toBeVisible();
  await expect(page.getByText("Ruth leaves.")).toBeVisible();
  await reopen.click();
  await expect(page.getByText(/Only the goodbye goes/)).toBeVisible();
  await page.getByRole("button", { name: "Reopen", exact: true }).click();
  await expect(page.locator("#say")).toHaveValue("Take care, Ruth.");
  await expect(page.locator(".bubble", { hasText: "Hi." })).toBeVisible();
  await expect(page.getByText("Ruth leaves.")).toHaveCount(0);
  await page.locator("#say").fill("");

  await end();
  await page.getByRole("button", { name: /^Next session with/ }).click();
  await expect(page.getByText("Read last session")).toBeVisible();
  await page.getByRole("button", { name: /^More about/ }).click();
  await page.getByRole("button", { name: "Session 1" }).click();
  await reopen.click();
  await expect(page.getByText(/delete session 2 first/)).toBeVisible();
  await noAxeProblems(page);
  await page.getByRole("button", { name: "Go to session 2" }).click();
  await expect(page.getByText("Read last session")).toBeVisible();
});

test("words that couldn't be sent stay in the box", async ({ page }) => {
  await signUp(page);
  await inSession(page);
  await page.route("**/send-to-patient", (route) => route.abort());
  await page.locator("#say").fill("Hello there.");
  await page.locator("#say").press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Couldn't connect. Try again.");
  await expect(page.locator("#say")).toHaveValue("Hello there.");
});

test("practising one skill", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Practise one skill/ }).click();
  await expect(page).toHaveURL(/\/practice$/);
  await page.getByRole("button", { name: /Any skill/ }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.locator("#practise").fill("That sounds exhausting.");
  await page.locator("#practise").press("Enter");
  await expect(page.getByLabel("How it did")).toBeVisible();
  await expect(page).toHaveURL(/\/practice\/.+/);

  // It goes on, a reply can be taken back, and all of it is there after a reload.
  await page.locator("#practise").fill("What are the evenings like?");
  await page.locator("#practise").press("Enter");
  await expect(page.getByLabel("How it did")).toHaveCount(2);
  await page.getByRole("button", { name: "Take back" }).last().click();
  await expect(page.getByLabel("How it did")).toHaveCount(1);
  await expect(page.locator("#practise")).toHaveValue("What are the evenings like?");
  await page.getByRole("button", { name: "Evaluate", exact: true }).click();
  await page.getByRole("button", { name: "See the evaluation" }).click();
  await expect(page.getByLabel("CBT", { exact: true })).toBeVisible();
  await noAxeProblems(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "Open the evaluation" })).toBeVisible();
  await expect(page.getByLabel("How it did")).toHaveCount(1);
});

test("a new patient can be made different before the first session", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /Random patient/ }).click();
  await expect(page.getByText(/Not quite right\?/)).toBeVisible();
  await page.getByRole("button", { name: /^Make .+ 10 years older$/ }).click();
  await expect(page.locator("#say")).toHaveValue(/^Make .+ 10 years older$/);
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page).toHaveURL(/\/session\//);
  await expect(page.getByRole("button", { name: "Full profile" })).toBeVisible();
  await openPanel(page, "Coach");
  await expect(page.getByRole("button", { name: "fed up with therapy" })).toBeVisible();
  await expect(page.locator("#ask-coach")).toHaveAttribute("placeholder", /or change .+/);
});

test("practising with one of your own patients", async ({ page }) => {
  await signUp(page);
  await inSession(page);
  await page.goto("/practice");
  await page.getByRole("button", { name: /Hearing the feeling/ }).click();
  const yours = page.getByRole("group", { name: "One of your patients" }).getByRole("button");
  const name = (await yours.first().textContent()) ?? "";
  await yours.first().click();
  await expect(page.getByText(/Made up for practice/)).toBeVisible();
  await noAxeProblems(page);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator("#practise")).toHaveAttribute(
    "placeholder",
    `Reply to ${name.split(" ")[0]}`,
  );
  await expect(page.getByRole("button", { name: "Another moment" })).toBeVisible();
});

test("logging in where an old login has run out still brings the lists", async ({ page }) => {
  const email = await signUp(page);
  await inSession(page);
  const old = await page.context().cookies();
  await page.request.post("/_agent-native/auth/logout", { data: {} });
  await page.context().addCookies(old);
  // The page takes them for someone who is signed in, and asks for their lists ahead of time.
  const refused = page.waitForResponse(/list-patients/);
  await page.goto("/");
  expect((await refused).status()).toBe(401);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).last().click();
  await expect(atHome(page)).toBeVisible();
  await openPanel(page, "Your patients, chats and practice");
  await expect(page.getByText("Skills you practise are kept here.")).toBeVisible();
  await expect(page.getByText("Couldn’t load these.")).toHaveCount(0);
});

test("nobody sees somebody else's session", async ({ page, browser }) => {
  await signUp(page);
  await inSession(page);
  const address = page.url();
  const other = await (await browser.newContext()).newPage();
  await signUp(other);
  await other.goto(address);
  await expect(other.getByText("That session isn’t here any more.")).toBeVisible();
});

test("when the server can't be reached, it doesn't look like being logged out", async ({
  page,
}) => {
  await signUp(page);
  await page.route("**/auth/session", (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("heading", { name: "Couldn’t connect" })).toBeVisible();
  await page.unroute("**/auth/session");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(atHome(page)).toBeVisible();
});

test("the admin's address needs the link from the log", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("needs the link in the server’s log");
});

test("deleting the account", async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("button", { name: "Delete it all" })).toBeDisabled();
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Delete it all" }).click();
  await expect(page.getByRole("heading", { name: /Practise therapy/ })).toBeVisible();
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.locator(".auth-form").getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
});

test("the menu never lies over what you read", async ({ page }) => {
  for (const path of ["/", "/how-it-works", "/privacy"]) {
    await page.goto(path);
    const menu = page.locator(".bar");
    await expect(menu).toBeInViewport();
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 400 });
    await page.evaluate(() => window.scrollTo(0, 200));
    await expect(menu).not.toBeInViewport();
  }
});

test("the page runs every script it means to, and is refused none", async ({ page }) => {
  const refused: string[] = [];
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) refused.push(message.text());
  });
  await signUp(page);
  await inSession(page);
  await say(page, "Hi.");
  await page.goto("/");
  await expect(atHome(page)).toBeVisible();
  expect(refused).toEqual([]);
  // Each page its own nonce, and kept by nobody.
  const nonces = [];
  for (const load of [1, 2]) {
    const headers = (await page.request.get("/")).headers();
    expect(headers["cache-control"], `load ${load}`).toBe("no-store");
    nonces.push(headers["content-security-policy"]?.match(/'nonce-([^']+)'/)?.[1]);
  }
  expect(nonces[0]).toBeTruthy();
  expect(nonces[0]).not.toBe(nonces[1]);
});

test("the film opens over the page, may be fetched, and gives the page back", async ({ page }) => {
  let fetched = false;
  await page.route("https://couched.github.io/**", (route) => {
    fetched = true; // Only asked once the page's own policy has let it through.
    return route.abort();
  });
  await page.goto("/");
  const open = page.getByRole("button", { name: /See it in action/ });
  await open.click();
  const cinema = page.getByRole("dialog", { name: "Couched in action" });
  await expect(cinema.getByRole("button", { name: "Hold a session" })).toBeVisible();
  await expect.poll(() => fetched).toBe(true);
  await page.keyboard.press("Escape");
  await expect(cinema).toBeHidden();
  await expect(open).toBeFocused();
});

test("the form asks for as long a password as the server does", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign up" }).click();
  const field = page.getByLabel("Password");
  const asked = Number((await field.getAttribute("placeholder"))?.match(/^\d+/)?.[0]);
  expect(asked).toBeGreaterThan(0);
  // The server itself turns down one character less, whatever the form does.
  const tooShort = await page.request.post("/_agent-native/auth/register", {
    headers: { origin: new URL(page.url()).origin },
    data: { email: someone(), password: "x".repeat(asked - 1) },
  });
  expect(tooShort.status()).toBe(400);
  expect((await tooShort.json()).error).toContain(`at least ${asked} characters`);
  // And exactly that many is enough.
  await page.getByLabel("Email").fill(someone());
  await field.fill("x".repeat(asked));
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(atHome(page)).toBeVisible();
});

test("scripts and styles are sent compressed, and unpack to the same thing", async ({ page }) => {
  const files: string[] = [];
  page.on("response", (response) => {
    if (/\/assets\/.+\.(js|css)$/.test(response.url())) files.push(response.url());
  });
  await page.goto("/", { waitUntil: "load" });
  expect(files.length).toBeGreaterThan(5);
  for (const file of new Set(files)) {
    const as = (encoding: string) =>
      page.request.get(file, { headers: { "accept-encoding": encoding } });
    const plain = await as("identity");
    expect(plain.headers()["content-encoding"], file).toBeUndefined();
    const whole = await plain.body();
    if (whole.length < 1024) continue; // Too small to be worth it.
    for (const encoding of ["br", "gzip"]) {
      const small = await as(encoding);
      expect(small.headers()["content-encoding"], file).toBe(encoding);
      expect(small.headers()["vary"], file).toMatch(/accept-encoding/i);
      expect(small.headers()["cache-control"], file).toContain("immutable");
      expect(whole.equals(await small.body()), file).toBe(true);
    }
  }
});

test("a card over the page keeps the keyboard inside it", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("banner").getByRole("button", { name: "Contact" }).click();
  const card = page.getByRole("dialog");
  await expect(card).toBeVisible();
  // Past the last thing in the card the browser may take the keyboard to its
  // own toolbar (the page's body has it then); never to the page behind.
  const where = () =>
    card.evaluate((it) => {
      const now = document.activeElement;
      if (it.contains(now)) return "card";
      return now === document.body ? "browser" : `${now?.tagName}.${now?.className}`;
    });
  const went = new Set<string>();
  for (let tab = 0; tab < 12; tab++) {
    await page.keyboard.press(tab % 3 ? "Tab" : "Shift+Tab");
    went.add(await where());
  }
  expect([...went].filter((place) => place !== "browser")).toEqual(["card"]);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(card).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(card).toBeHidden();
});

test("nothing in the way for a keyboard or a screen reader", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign up" })).toBeVisible();
  await noAxeProblems(page);
  await signUp(page);
  await noAxeProblems(page);
  await inSession(page);
  await say(page, "Hi.");
  await openPanel(page, "Coach");
  await noAxeProblems(page);
});
