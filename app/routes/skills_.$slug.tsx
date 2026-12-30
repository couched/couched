import { type LoaderFunctionArgs, type MetaArgs, useParams } from "react-router";

import { FIRST_FONT } from "@/couched/fonts";
import { headOf, trail } from "@/public-pages/head";
import { Page } from "@/public-pages/Page";
import { SKILL_PAGES, skillAt, skillPath } from "@/public-pages/skill-pages";

import { skillById } from "../../server/domain/skills";

import stylesheet from "@/couched/couched.css?url";
import pageStyles from "@/public-pages/public.css?url";

export const links = () => [
  FIRST_FONT,
  { rel: "stylesheet", href: stylesheet },
  { rel: "stylesheet", href: pageStyles },
];

export function loader({ params }: LoaderFunctionArgs) {
  if (!skillAt(params.slug ?? "")) throw new Response(null, { status: 404 });
  return null;
}

export function meta({ params, matches }: MetaArgs) {
  const id = skillAt(params.slug ?? "");
  if (!id) return [{ title: "Couched" }];
  const { title, description } = SKILL_PAGES[id];
  const path = skillPath(id);
  return headOf(matches, {
    path,
    title: `${title} | Couched`,
    description,
    facts: (address) => [
      trail(address, [
        ["Couched", "/"],
        ["Therapy skills", "/skills"],
        [skillById(id).name, path],
      ]),
    ],
  });
}

export default function Skill() {
  const id = skillAt(useParams().slug ?? "");
  if (!id) return null;
  const { title, lead, moment, client, closes, opens, remember, read, next } = SKILL_PAGES[id];
  return (
    <Page>
      <p className="up">
        <a href="/skills">Therapy skills</a>
      </p>
      <h1>{title}</h1>
      <p className="lead">{lead}</p>

      <h2>The moment</h2>
      <p className="moment-is">{moment}</p>
      <blockquote className="said">“{client}”</blockquote>

      <h2>What closes it</h2>
      <Lines lines={[closes]} />

      <h2>What opens it</h2>
      <Lines lines={opens} />

      <h2>Worth remembering</h2>
      <ul>
        {remember.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <a className="btn" href={`/practice?skill=${id}`}>
        Practise this with an AI client
      </a>

      {read.length ? (
        <>
          <h2>Read more</h2>
          <ul>
            {read.map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.title}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2>Skills close to this one</h2>
      <ul>
        {next.map((other) => (
          <li key={other}>
            <a href={skillPath(other)}>{SKILL_PAGES[other].title}</a>
          </li>
        ))}
      </ul>
    </Page>
  );
}

const Lines = ({ lines }: { lines: { say: string; why: string }[] }) => (
  <div className="lines">
    {lines.map(({ say, why }) => (
      <div key={say}>
        <blockquote>“{say}”</blockquote>
        <p>{why}</p>
      </div>
    ))}
  </div>
);
