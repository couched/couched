import { useState } from "react";

import type { Review } from "./api";
import { Sources } from "./CoachWords";
import { Alternative } from "./Evaluation";
import { firstName } from "./names";

const RISK: Record<Review["risk"]["level"], { label: string; tone: string }> = {
  "not-indicated": { label: "No risk indicated", tone: "calm" },
  "too-early": { label: "Risk: too early to say", tone: "calm" },
  "explored-well": { label: "Risk explored well", tone: "good" },
  "partly-explored": { label: "Risk partly explored", tone: "warn" },
  missed: { label: "Risk missed", tone: "bad" },
};

/**
 * Feedback after a session: why they stopped coming, if they did, risk, how it went, the moment that mattered most,
 * and what to practise next. The rest opens if they want it.
 */
export function ReviewCard({
  review,
  onPractise,
  onAnswer,
}: {
  review: Review;
  onPractise: (skill: string) => void;
  onAnswer: (question: string) => void;
}) {
  const [all, setAll] = useState(false);
  const first = firstName(review.patientName);
  const risk = RISK[review.risk.level];
  const [main, ...others] = review.moments;
  return (
    <article className="fb" aria-label={`Feedback on session ${review.number} with ${first}`}>
      {review.urgent ? (
        <section className="rv-urgent">
          <h4>Today</h4>
          <p>{review.urgent}</p>
        </section>
      ) : null}
      {review.lost ? (
        <section>
          <h4>{first} didn&rsquo;t come back</h4>
          <p>{review.lost}</p>
        </section>
      ) : null}
      <section className={`rv-risk ${review.urgent && risk.tone !== "good" ? "bad" : risk.tone}`}>
        <h4>{risk.label}</h4>
        <p>{review.risk.text}</p>
        {review.raise ? (
          <p>
            <b>For supervision:</b> {review.raise}
          </p>
        ) : null}
      </section>
      {review.overall ? (
        <section>
          <h4>How it went</h4>
          <p>{review.overall}</p>
        </section>
      ) : null}
      {main ? (
        <section>
          <h4>What mattered most</h4>
          <Moment moment={main} />
        </section>
      ) : null}
      <section>
        <h4>Practise next: {review.skill.name}</h4>
        <p>{review.skill.why}</p>
        {review.skill.id ? (
          <button
            className="small-btn main"
            type="button"
            onClick={() => onPractise(review.skill.id!)}
          >
            Practise this
          </button>
        ) : (
          <p className="try">
            <span>Try</span> &ldquo;{review.skill.tryThis}&rdquo;
          </p>
        )}
      </section>
      {all ? (
        <>
          {others.length ? (
            <section>
              <h4>Also worth a look</h4>
              {others.map((moment, n) => (
                <Moment key={`${moment.turnIdx}-${n}`} moment={moment} />
              ))}
            </section>
          ) : null}
          {review.ending ? (
            <section>
              <h4>How it ended</h4>
              <p>{review.ending}</p>
            </section>
          ) : null}
          <section>
            <h4>{first}</h4>
            <p>
              {review.trust.start === review.trust.end
                ? `Trust stayed ${review.trust.end}`
                : `Trust went from ${review.trust.start} to ${review.trust.end}`}{" "}
              (the AI&rsquo;s estimate).
            </p>
            {review.cameOut.map((item) => (
              <p key={item}>Came out: {item}</p>
            ))}
          </section>
          <section>
            <h4>A question for you</h4>
            <p>{review.question}</p>
            <button className="small-btn" type="button" onClick={() => onAnswer(review.question)}>
              Talk it through with the Coach
            </button>
          </section>
          <Sources sources={review.sources} />
        </>
      ) : (
        <button className="small-btn" type="button" onClick={() => setAll(true)}>
          Show the rest
        </button>
      )}
    </article>
  );
}

function Moment({ moment }: { moment: Review["moments"][number] }) {
  const { example } = moment;
  return (
    <div className="rv-moment">
      <blockquote>&ldquo;{moment.said}&rdquo;</blockquote>
      <p>{moment.what}</p>
      {moment.tryInstead ? <Alternative words={moment.tryInstead} /> : null}
      {example ? (
        <details className="real">
          <summary>How a counsellor answered something similar</summary>
          <p>
            <span>Client:</span> {example.client}
          </p>
          <p>
            <span>
              Counsellor
              {example.label && COUNSELLOR_MOVE[example.label]
                ? `, who ${COUNSELLOR_MOVE[example.label]}`
                : ""}
              :
            </span>{" "}
            {example.counsellor}
          </p>
          <p className="src">
            {example.url ? (
              <a href={example.url} target="_blank" rel="noopener noreferrer">
                {example.source}
              </a>
            ) : (
              example.source
            )}
          </p>
        </details>
      ) : null}
    </div>
  );
}

/** AnnoMI's annotation of the counsellor's turn, as a phrase. */
const COUNSELLOR_MOVE: Record<string, string> = {
  "complex reflection": "used a complex reflection",
  "simple reflection": "used a simple reflection",
  "open question": "asked an open question",
  "closed question": "asked a closed question",
  "information or advice": "offered information",
};
