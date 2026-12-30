import type { MetaArgs } from "react-router";

import { FIRST_FONT } from "@/couched/fonts";
import { headOf, trail } from "@/public-pages/head";
import { Page } from "@/public-pages/Page";
import { skillPath } from "@/public-pages/skill-pages";

import stylesheet from "@/couched/couched.css?url";
import pageStyles from "@/public-pages/public.css?url";

export const links = () => [
  FIRST_FONT,
  { rel: "stylesheet", href: stylesheet },
  { rel: "stylesheet", href: pageStyles },
];

export const meta = ({ matches }: MetaArgs) =>
  headOf(matches, {
    path: "/how-it-works",
    title: "AI client simulator for therapists and students | Couched",
    description:
      "How practising therapy with an AI client works: describe a patient, hold a session, then get feedback on your replies from CBT, DBT, IFS and other views.",
    facts: (address) => [
      trail(address, [
        ["Couched", "/"],
        ["How it works", "/how-it-works"],
      ]),
    ],
  });

export default function HowItWorks() {
  return (
    <Page>
      <h1>An AI client to practise therapy with</h1>
      <p className="lead">
        Couched is a client simulator for therapists, counsellors and psychology students. You hold
        a session by text with an invented patient, and find out how your replies come across before
        you say them to someone real.
      </p>

      <h2>Who you meet</h2>
      <p>
        Describe anyone: “a nurse in her thirties with panic attacks, who cancels when sessions get
        close”. Or meet someone at random. Each patient has a life, a way of talking and things they
        don’t say straight away. They remember earlier sessions, and life goes on in between. Treat
        them badly and they may not come back.
      </p>

      <h2>How the feedback works</h2>
      <p>
        Nothing is judged until you ask. Then any reply can be looked at from several points of view
        at once: CBT, DBT, person-centred, psychodynamic and general, with IFS, motivational
        interviewing and ACT to add. Each says what your reply did and what you could have said
        instead. You can take a reply back and try another, or ask for feedback on the whole
        session.
      </p>
      <p>
        While someone’s safety is in question, a reply is looked at for that alone. You can also ask
        the Coach anything along the way. The patient never hears.
      </p>

      <h2>Practise one skill</h2>
      <p>
        Short on time? Take one moment and one reply, such as{" "}
        <a href={skillPath("suicide")}>asking about suicide</a>,{" "}
        <a href={skillPath("advice")}>holding back advice</a> or{" "}
        <a href={skillPath("repair")}>repairing a rupture</a>. <a href="/skills">See all fifteen</a>
        . Do it with anyone you describe, or with one of your own patients, and carry on from there
        if you like.
      </p>

      <h2>Does practising with AI help?</h2>
      <p>
        It’s early, but there is a sign that feedback matters. In{" "}
        <a href="https://arxiv.org/abs/2505.02428" target="_blank" rel="noopener noreferrer">
          a randomised study of 94 novice counsellors
        </a>
        , those who practised with an AI patient and got feedback improved in client-centred skills.
        Those who only practised didn’t, and their empathy went down. That study used another tool,
        not Couched.
      </p>

      <h2>What it isn’t</h2>
      <p>
        It isn’t therapy, and it doesn’t replace supervision or real clients. AI patients and AI
        feedback both get things wrong. Never type in anything about a real client.
      </p>

      <h2>What it costs</h2>
      <p>
        Couched is free and open source. The AI behind it costs money to run, so there can be a
        daily limit. You can add your own Claude key, or run all of it on your own machine.
      </p>

      <a className="btn" href="/">
        Meet a patient
      </a>
    </Page>
  );
}
