/** What the site answers at all, sent the way a person trying to get round it would send it. */
import { createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { request as http } from "node:http";

import { expect, test } from "@playwright/test";

const PASSWORD = "a long enough password";
const ADMIN = "admin@example.com";
const someone = () => `e2e-${crypto.randomUUID()}@example.com`;

/** The framework's own, which Couched doesn't use. Each would get round the limits or show what a patient holds back. */
const CLOSED = [
  ["POST", "/_agent-native/agent-chat"],
  ["GET", "/_agent-native/agent-chat/threads"],
  ["POST", "/_agent-native/actions/manage-agent-engine"],
  ["POST", "/_agent-native/actions/db-query"],
  ["POST", "/_agent-native/actions/db-exec"],
  ["GET", "/_agent-native/actions/list-api-keys"],
  ["POST", "/_agent-native/actions/ask-agent"],
  ["POST", "/_agent-native/mcp"],
  ["GET", "/_agent-native/health"],
  ["POST", "/_agent-native/a2a"],
  ["GET", "/.well-known/agent-card.json"],
  ["POST", "/_agent-native/auth/ba/sign-up/email"],
  ["POST", "/_agent-native/auth/ba/sign-in/email"],
  ["POST", "/_agent-native/files/upload"],
  ["GET", "/_agent-native//actions/db-query"],
  ["GET", "/%5Fagent-native/actions/db-query"],
  ["GET", "/_AGENT-NATIVE/actions/db-query"],
] as const;

test("nothing of the framework's own answers, even when signed in", async ({ page }) => {
  await page.goto("/");
  const email = someone();
  await page.request.post("/_agent-native/auth/register", { data: { email, password: PASSWORD } });
  const login = await page.request.post("/_agent-native/auth/login", {
    data: { email, password: PASSWORD },
  });
  expect(login.status()).toBe(200);
  expect(await (await page.request.get("/_agent-native/auth/session")).json()).toMatchObject({
    email,
  });
  for (const [method, path] of CLOSED) {
    const answer = await page.request.fetch(path, {
      method,
      data: method === "POST" ? {} : undefined,
    });
    expect(answer.status(), `${method} ${path}`).toBe(404);
  }
  expect((await page.request.get("/_agent-native/actions/list-patients")).status()).toBe(200);
  expect(
    (await page.request.get("/_agent-native/actions/get-admin-numbers?range=7")).status(),
  ).toBe(404);
});

test.describe("the admin's address", () => {
  test("can't be signed up without the link, however it is sent", async ({ request }) => {
    const ways = [
      { form: { email: ADMIN, password: PASSWORD } },
      {
        headers: { "content-type": "text/plain" },
        data: JSON.stringify({ email: ADMIN, password: PASSWORD }),
      },
      { multipart: { email: ADMIN, password: PASSWORD } },
      {
        headers: { "content-type": "application/json" },
        data: { email: ADMIN.toUpperCase(), password: PASSWORD },
      },
      {
        headers: { "content-type": "application/json" },
        data: { email: ` ${ADMIN} `, password: PASSWORD },
      },
    ];
    for (const way of ways) {
      const answer = await request.post("/_agent-native/auth/register", way);
      expect([403, 415], JSON.stringify(way)).toContain(answer.status());
    }
    const login = await request.post("/_agent-native/auth/login", {
      data: { email: ADMIN, password: PASSWORD },
    });
    expect(login.ok()).toBe(false);
  });
});

test("the admin can read the database, and nobody else can", async ({ page, browser }) => {
  // The link's code, made with the secret in compose.e2e.yaml, as the log would print it.
  const setup = createHmac("sha256", "only-for-the-end-to-end-test-0123456789")
    .update(`couched admin ${ADMIN}`)
    .digest("base64url")
    .slice(0, 32);
  // Not the password the test above tries.
  const data = { email: ADMIN, password: `${PASSWORD} of the admin`, setup };
  await page.goto("/");
  await page.request.post("/_agent-native/auth/register", { data });
  expect((await page.request.post("/_agent-native/auth/login", { data })).ok()).toBe(true);

  await page.goto("/admin");
  await page.getByRole("link", { name: "Data" }).click();
  await expect(page.getByRole("heading", { name: "patients" })).toBeVisible();
  // A list beside the rows, or one to pick from on a phone.
  const pick = async (table: string) => {
    const narrow = page.getByRole("combobox", { name: "Table" });
    if (await narrow.isVisible()) {
      await narrow.selectOption(table);
      return;
    }
    const name = page.getByRole("button", { name: new RegExp(`^${table}\\b`) });
    if (!(await name.isVisible())) await page.getByText("Agent Native’s own").click();
    await name.click();
  };
  await pick("user");
  await page.getByRole("searchbox").fill(ADMIN);
  await expect(page.getByRole("status")).toHaveText("1–1 of 1");
  await page.locator("tbody th button").click();
  await expect(page.locator("dd").getByText(ADMIN)).toBeVisible();
  await pick("account");
  await expect(page.getByText(/^Not shown: .*password/)).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await other.goto("/");
  const them = { email: someone(), password: PASSWORD };
  await other.request.post("/_agent-native/auth/register", { data: them });
  await other.request.post("/_agent-native/auth/login", { data: them });
  for (const action of ["list-tables", "read-table?table=patients"])
    expect((await other.request.get(`/_agent-native/actions/${action}`)).status()).toBe(404);
  await other.goto("/admin/data");
  await expect(other).toHaveURL(/\/$/);
});

test("logins are counted however they are sent", async ({ request }) => {
  const form = await request.post("/_agent-native/auth/login", {
    form: { email: someone(), password: "wrong" },
  });
  expect(form.status()).toBe(415);
});

test("a body that doesn't say how long it is isn't read", async ({ baseURL }) => {
  const status = await new Promise<number>((resolve, reject) => {
    const sending = http(
      new URL("/_agent-native/auth/register", baseURL),
      { method: "POST", headers: { "content-type": "application/json" } },
      (answer) => {
        answer.resume();
        resolve(answer.statusCode ?? 0);
      },
    );
    sending.on("error", reject);
    // No length given, so it goes in pieces, and could go on for ever.
    sending.write(`{"email":"${someone()}","password":"`);
    sending.end(`${"a".repeat(64 * 1024)}"}`);
  });
  expect(status).toBe(411);
});

test("an assistant can sign in to connect, through the framework's own page", async ({ page }) => {
  const email = someone();
  await page.goto("/");
  await page.request.post("/_agent-native/auth/register", { data: { email, password: PASSWORD } });
  await page.context().clearCookies();
  const redirect = "http://127.0.0.1:45999/callback";
  const client = (await (
    await page.request.post("/mcp/oauth/register", {
      data: {
        client_name: "Test",
        redirect_uris: [redirect],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
    })
  ).json()) as { client_id: string };
  const verifier = "a".repeat(64);
  const challenge = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  ).toString("base64url");
  const back = page.waitForRequest((sent) => sent.url().startsWith(redirect));
  await page.route(`${redirect}**`, (route) => route.fulfill({ body: "ok" }));
  const asking = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: redirect,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s",
    resource: `${new URL(page.url()).origin}/mcp`,
  });
  await page.goto(`/mcp/oauth/authorize?${asking}`);
  await page
    .getByRole("tab", { name: /sign in/i })
    .or(page.getByRole("button", { name: /^sign in$/i }))
    .first()
    .click()
    .catch(() => undefined);
  await page.locator("input[type=email]:visible").fill(email);
  await page.locator("input[type=password]:visible").fill(PASSWORD);
  await page.locator("input[type=password]:visible").press("Enter");
  await page.getByRole("button", { name: /authori[sz]e/i }).click();
  const code = new URL((await back).url()).searchParams.get("code");
  expect(code).toBeTruthy();

  // What it can do once it's in: Couched's own actions, and nothing of the framework's.
  const origin = new URL(page.url()).origin;
  const { access_token: token } = (await (
    await page.request.post("/mcp/oauth/token", {
      form: {
        grant_type: "authorization_code",
        code: code!,
        redirect_uri: redirect,
        client_id: client.client_id,
        code_verifier: verifier,
        resource: `${origin}/mcp`,
      },
    })
  ).json()) as { access_token: string };
  const ask = async (method: string, params = {}) => {
    const answer = await page.request.post("/mcp", {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
      },
      data: { jsonrpc: "2.0", id: 1, method, params },
    });
    const text = await answer.text();
    return JSON.parse(
      text.startsWith("{")
        ? text
        : text
            .split("\n")
            .findLast((line) => line.startsWith("data:"))!
            .slice(5),
    ) as { result: { tools: { name: string }[] } };
  };
  await ask("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test", version: "1" },
  });
  const tools = (await ask("tools/list")).result.tools.map(({ name }) => name);
  // Exactly the actions that say they are for assistants, and the framework's two for finding one.
  const forAssistants = readdirSync("actions")
    .filter((file) => /^[a-z-]+\.ts$/.test(file))
    .filter((file) => readFileSync(`actions/${file}`, "utf8").includes("mcpTool: true"))
    .map((file) => file.replace(/\.ts$/, ""));
  expect(forAssistants).toContain("send-to-patient");
  expect(tools.toSorted()).toEqual([...forAssistants, "call-tool", "tool-search"].toSorted());
  // An assistant's call to a model goes through, as theirs: one with nobody signed in would be refused.
  const made = (await ask("tools/call", {
    name: "create-patient",
    arguments: { random: true },
  })) as unknown as { result: { isError?: boolean } };
  expect(made.result.isError ?? false).toBe(false);
  // The two for finding one can't be used to reach anything else.
  for (const name of ["delete-account", "save-own-key", "ask-coach", "db-query"]) {
    const { result } = (await ask("tools/call", {
      name: "call-tool",
      arguments: { name, arguments: {} },
    })) as unknown as { result: { isError?: boolean; content: { text: string }[] } };
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("call-tool runs only");
  }

  // Deleting the account ends it, and it stays ended if somebody signs up with that address later.
  const status = async () =>
    (
      await page.request.post("/mcp", {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-06-18",
        },
        data: { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      })
    ).status();
  expect(await status()).toBe(200);
  await page.goto("/");
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Delete it all" }).click();
  await expect(page.getByRole("heading", { name: /Practise therapy/ })).toBeVisible();
  expect(await status()).toBe(401);
  await page.request.post("/_agent-native/auth/register", { data: { email, password: PASSWORD } });
  expect(await status()).toBe(401);
});
