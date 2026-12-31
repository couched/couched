import { type MetaArgs, useLoaderData } from "react-router";

import { FIRST_FONT } from "@/couched/fonts";
import { headOf, trail } from "@/public-pages/head";
import { Page } from "@/public-pages/Page";

import { engineChoice } from "../../server/llm/engine-choice";
import { personCheck } from "../../server/security/person-check";

import stylesheet from "@/couched/couched.css?url";
import pageStyles from "@/public-pages/public.css?url";

export const links = () => [
  FIRST_FONT,
  { rel: "stylesheet", href: stylesheet },
  { rel: "stylesheet", href: pageStyles },
];

export const meta = ({ matches }: MetaArgs) =>
  headOf(matches, {
    path: "/privacy",
    title: "Privacy | Couched",
    description:
      "What Couched keeps about you, who else sees it, how long it stays and how to delete it. No ads, no tracking, and never real clients.",
    facts: (address) => [
      trail(address, [
        ["Couched", "/"],
        ["Privacy", "/privacy"],
      ]),
    ],
  });

/** What is true of this copy: anyone can run one, with another model, or without Cloudflare. */
export const loader = () => {
  const env = process.env; // guard:allow-env-credential — which model is set up and who runs the site, never a key
  return {
    runBy: env.COUCHED_RUN_BY?.trim() || null,
    model: engineChoice(env) === "openai" ? ("openai" as const) : ("claude" as const),
    cloudflare: personCheck() !== null,
  };
};

export default function Privacy() {
  const { runBy, model, cloudflare } = useLoaderData<typeof loader>();
  return (
    <Page>
      <h1>Privacy</h1>
      <p className="lead">
        Couched keeps what you write, so you can come back to it. There are no ads and no tracking,
        and nothing is sold.
      </p>

      <h2>Never real clients</h2>
      <p>
        The patients here are invented. Please don’t type in anything about a real client, not in a
        session, not to the Coach. Couched is for people aged 18 and over.
      </p>

      <h2>What is kept</h2>
      <ul>
        <li>Your email, and your password in a form nobody can read back.</li>
        <li>
          What you write and what comes back: patients, sessions, practice, feedback and chats with
          the Coach.
        </li>
        <li>For each login: when, from which internet address, and with which browser.</li>
        <li>
          How much AI you used, and the name of the website that brought you here, if one did.
        </li>
        <li>Your own Claude key, if you add one. It is encrypted.</li>
        <li>What you send with Contact.</li>
      </ul>
      <p>Cookies are only used to keep you logged in and your account safe.</p>

      <h2>Who else sees it</h2>
      <ul>
        <li>
          <b>The AI.</b> What you write goes to{" "}
          {model === "openai" ? (
            "OpenAI, in the US, which makes the model"
          ) : (
            <>
              Anthropic, in the US, which makes Claude. It doesn’t train on it unless whoever runs
              this site agrees to that, and{" "}
              <a
                href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data"
                target="_blank"
                rel="noopener noreferrer"
              >
                normally deletes it within 30 days
              </a>
            </>
          )}
          . Your email isn’t sent.
        </li>
        <li>
          <b>Whoever runs this site.</b> They can read what is in the database, your sessions
          included, so don’t write anything you wouldn’t want them to see.
        </li>
        {cloudflare ? (
          <li>
            <b>Cloudflare.</b> Everything between you and this site passes through it, and it checks
            that sign-ups and messages come from people. For that it looks at your internet address
            and browser.{" "}
            <a
              href="https://www.cloudflare.com/turnstile-privacy-policy/"
              target="_blank"
              rel="noopener noreferrer"
            >
              How that check handles data
            </a>
          </li>
        ) : null}
        <li>
          <b>GitHub,</b> only if you play the film on the homepage. It comes from there, so GitHub
          sees your internet address.
        </li>
        <li>The company whose servers this site runs on, which stores it all.</li>
      </ul>

      <h2>How long it stays</h2>
      <p>
        Until you delete it. You can delete a session, a patient or a chat whenever you like, or
        your whole account, from the account menu, with everything in it. A message sent with
        Contact before you had an account stays until whoever runs this site deletes it.
      </p>
      <p>
        One thing stays after that: a scrambled form of your email, with when you left and how much
        AI you had used. Otherwise a new account would reset the daily limit. Backups may hold
        deleted things for up to a month.
      </p>

      <h2>Your rights</h2>
      <p>
        What you signed up for can’t work without this, and that is the reason it is kept. You can
        ask for a copy, or to have something corrected or deleted: use Contact on the homepage. You
        can also complain to the data protection authority where you live, such as the{" "}
        <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener noreferrer">
          ICO
        </a>{" "}
        in the UK.
      </p>

      <h2>Who runs this site</h2>
      <p>
        {runBy
          ? `${runBy}.`
          : "Couched is open source, so anyone can run a copy. Ask whoever gave you this address."}
      </p>
      <p>Last changed on 30 December 2026.</p>
    </Page>
  );
}
