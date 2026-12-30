/**
 * Puts the gate (server/security/gate.ts) in front of everything. It has to be
 * registered before the framework's own routes, which is what the 0 in the file
 * name is for.
 */
import { defineNitroPlugin, getH3App } from "@agent-native/core/server";

import { siteFrom } from "../domain/found.js";
import { adminLinks } from "../security/admin-sign-up.js";
import { gate } from "../security/gate.js";
import { hardenHeaders } from "../security/headers.js";
import { personCheck } from "../security/person-check.js";

// The framework's audit trail would keep a second copy of every word typed to a
// patient, and keep it after the session is deleted.
process.env.AGENT_NATIVE_AUDIT_ENABLED = "false"; // guard:allow-env-mutation — once, at the start, the same for everyone

export default defineNitroPlugin((nitroApp) => {
  getH3App(nitroApp).use("", gate);
  const { listed } = siteFrom(process.env);
  nitroApp.hooks.hook("response", (response: Response) => {
    hardenHeaders(response.headers);
    if (!listed) response.headers.set("x-robots-tag", "noindex");
  });
  console.log(
    listed
      ? "[search] Search engines may list this site."
      : "[search] Hidden from search engines. COUCHED_SEARCH=on lets them list it.",
  );
  // Only one of its two keys set stops the start here, rather than every sign-up later.
  console.log(
    personCheck()
      ? "[people] Cloudflare Turnstile checks that whoever signs up or writes to us is a person."
      : "[people] Not checked for robots. See COUCHED_TURNSTILE_SITE_KEY in docs/running-it-for-others.md.",
  );
  void sayHowToSetUp();
});

/** The very first time, the accounts table takes a moment to be there. */
async function sayHowToSetUp(): Promise<void> {
  const { address } = siteFrom(process.env);
  for (let tries = 1; tries <= 12; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const links = await adminLinks(address).catch(() => null);
    if (!links) continue;
    for (const { email, link } of links)
      console.log(`[admin] ${email} has no account yet. To sign up with it, open ${link}`);
    return;
  }
  console.warn("[admin] Couldn’t check whether the admin has an account.");
}
