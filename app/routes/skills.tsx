import type { MetaArgs } from "react-router";

import { FIRST_FONT } from "@/couched/fonts";
import { headOf, trail } from "@/public-pages/head";
import { Page } from "@/public-pages/Page";
import { SKILL_PAGES, skillPath } from "@/public-pages/skill-pages";

import { SKILLS } from "../../server/domain/skills";

import stylesheet from "@/couched/couched.css?url";
import pageStyles from "@/public-pages/public.css?url";

export const links = () => [
  FIRST_FONT,
  { rel: "stylesheet", href: stylesheet },
  { rel: "stylesheet", href: pageStyles },
];

export const meta = ({ matches }: MetaArgs) =>
  headOf(matches, {
    path: "/skills",
    title: "Therapy skills to practise, with example replies | Couched",
    description:
      "Fifteen counselling and therapy skills, from opening a first session to asking about suicide. Example replies for each, and an AI client to practise with.",
    facts: (address) => [
      trail(address, [
        ["Couched", "/"],
        ["Therapy skills", "/skills"],
      ]),
    ],
  });

export default function Skills() {
  return (
    <Page>
      <h1>Therapy skills to practise</h1>
      <p className="lead">
        Fifteen moments every therapist meets. For each one: what a client might say, what closes
        the conversation, and what opens it. Then try it yourself with an AI client.
      </p>
      <h2>Pick one</h2>
      <ul className="skill-list">
        {SKILLS.map(({ id, about }) => (
          <li key={id}>
            <a href={skillPath(id)}>
              <b>{SKILL_PAGES[id].title}</b>
              <span>{about}</span>
            </a>
          </li>
        ))}
      </ul>
    </Page>
  );
}
