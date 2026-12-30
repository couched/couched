/**
 * For whoever runs the site: who comes, how far they get, what it costs and how
 * the feedback does. Counts only, and the messages people send from Contact;
 * what is in the database itself is on the page beside it (DataPage.tsx).
 */
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { dollars } from "../../server/domain/spending";
import { problem } from "../couched/api";
import { Icons } from "../couched/Icons";
import { Meter } from "../couched/Meter";
import { AdminBar, notForThem } from "./AdminBar";
import { adminApi, type AdminNumbers } from "./api";
import { amount, percent, seconds, typed } from "./chart";
import { Bars, Columns } from "./Columns";
import { Messages } from "./Messages";
import { People } from "./People";

const RANGES = [7, 30, 90];
const JOBS: Record<string, string> = {
  patient: "Patients’ replies",
  creator: "Creating patients and scenes",
  coach: "The Coach",
  feedback: "Feedback",
  safety: "Safety checks",
};
const FAILURES: Record<string, string> = {
  "provider-error": "The AI service had a problem",
  "no-result": "The AI answered with nothing usable",
  "invalid-result": "The AI’s answer didn’t fit",
  refused: "The AI declined to answer",
  aborted: "Cancelled",
  "own-key": "Someone’s own key stopped working",
};
const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);

export default function AdminPage() {
  const [range, setRange] = useState(30);
  const [numbers, setNumbers] = useState<AdminNumbers | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async (days: number) => {
    const mine = ++latest.current;
    setLoading(true);
    try {
      const found = await adminApi.numbers(days);
      if (mine !== latest.current) return;
      setNumbers(found);
      setError(null);
    } catch (err) {
      if (mine !== latest.current) return;
      if (notForThem(err)) return window.location.replace("/");
      setError(problem(err));
    }
    if (mine === latest.current) setLoading(false);
  }, []);
  useEffect(() => void load(range), [load, range]);

  if (!numbers) {
    return (
      <div className="admin quiet">
        <Icons />
        {error ? (
          <main className="admin-wait">
            <p role="alert">{error}</p>
            <button className="small-btn" type="button" onClick={() => void load(range)}>
              Try again
            </button>
          </main>
        ) : null}
      </div>
    );
  }

  const { today, days, limits, steps } = numbers;
  const joined = steps[0]?.people ?? 0;
  const dates = days.map(({ day }) => day);
  const spent = sum(days.map((day) => day.spent));
  const ownKeys = sum(days.map((day) => day.ownKeys));
  const calls = sum(numbers.jobs.map((job) => job.calls));
  const failed = sum(numbers.jobs.map((job) => job.failed));
  return (
    <div className="admin quiet">
      <div className="glow" aria-hidden="true" />
      <Icons />
      <AdminBar at="numbers" />

      <main className={loading ? "stale" : ""} aria-busy={loading}>
        <section className="now" aria-labelledby="now-title">
          <h1 id="now-title">Today</h1>
          <div className="now-money">
            <p className="figure">
              {dollars(today.spent)}
              <small>
                {limits.site === null ? "spent, with no limit" : `of ${dollars(limits.site)}`}
              </small>
            </p>
            {limits.site ? (
              <Meter
                value={today.spent}
                max={limits.site}
                tone={
                  today.spent >= limits.site
                    ? "full"
                    : today.spent >= limits.site * 0.8
                      ? "near"
                      : ""
                }
                says={`${dollars(today.spent)} of ${dollars(limits.site)} spent`}
              />
            ) : null}
            <p className="aside">
              {limits.site !== null && today.spent >= limits.site
                ? "The site has reached its limit. "
                : ""}
              {today.atLimit
                ? `${count(today.atLimit, "person", "people")} reached their own limit. `
                : ""}
              {numbers.estimated
                ? "Couched is running on your Claude subscription, so these are what the same calls would cost with a key. "
                : ""}
              Days start at midnight UTC.
            </p>
            <LimitsForm
              limits={limits}
              onSaved={(saved) => setNumbers((now) => now && { ...now, limits: saved })}
            />
          </div>
          <dl className="stats">
            <Stat name="New people" value={today.newPeople} />
            <Stat name="Active people" value={today.active} />
            <Stat name="Sessions" value={today.sessions} />
            <Stat name="Skills practised" value={today.practised} />
            <Stat name="Coach questions" value={today.coachQuestions} />
          </dl>
        </section>

        <Messages />

        <div className="range">
          <h2>The last</h2>
          <div className="seg" role="group" aria-label="How far back">
            {RANGES.map((span) => (
              <button
                key={span}
                type="button"
                aria-pressed={range === span}
                onClick={() => setRange(span)}
              >
                {span} days
              </button>
            ))}
          </div>
          {error ? (
            <p className="row-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <section className="cards three" aria-label="Over time">
          <Columns
            title="Active people"
            sum={`${percent(sum(days.map((day) => day.back)), sum(days.map((day) => day.back + day.fresh)))} returning`}
            days={dates}
            series={[
              { name: "Returning", tone: 1, values: days.map((day) => day.back) },
              { name: "First day", tone: 2, values: days.map((day) => day.fresh) },
            ]}
          />
          <Columns
            title="Sessions"
            sum={sum(days.map((day) => day.sessions)).toLocaleString("en")}
            days={dates}
            series={[{ name: "Sessions", tone: 1, values: days.map((day) => day.sessions) }]}
          />
          <Columns
            title="Money"
            sum={dollars(spent)}
            days={dates}
            whole={false}
            show={(value) => `$${value >= 10 ? Math.round(value) : value.toFixed(2)}`}
            series={[{ name: "Spent", tone: 1, values: days.map((day) => day.spent / 1_000_000) }]}
          />
        </section>

        <section className="cards two">
          <div className="card">
            <h3>How far new people get</h3>
            {joined ? (
              <Bars
                of={joined}
                rows={steps.map(({ name, people }, n) => ({
                  name,
                  value: people,
                  ...(n ? { note: percent(people, joined) } : {}),
                }))}
              />
            ) : (
              <Nothing>Nobody has signed up in this time.</Nothing>
            )}
          </div>
          <div className="card">
            <h3>Where they came from</h3>
            {numbers.cameFrom.length ? (
              <Bars
                rows={numbers.cameFrom.map(({ name, people }) => ({
                  name: name === "Unknown" ? "Typed it in, or unknown" : name,
                  value: people,
                }))}
              />
            ) : (
              <Nothing>Nobody has signed up in this time.</Nothing>
            )}
            <p className="aside">
              Put <code>?utm_source=linkedin</code> on the end of a link you share to see it here by
              name.
            </p>
          </div>
        </section>

        <People limit={limits.person} />

        <h2>What gets used</h2>
        <section className="cards two">
          <div className="stack">
            <div className="card">
              <h3>New patients</h3>
              <Bars
                rows={[
                  { name: "Described by them", value: numbers.patients.custom },
                  { name: "Random", value: numbers.patients.random },
                ]}
              />
            </div>
            <div className="card">
              <h3>Questions to the Coach</h3>
              <Bars
                rows={[
                  { name: "At home", value: numbers.coach.home },
                  { name: "About a session", value: numbers.coach.session },
                  { name: "While practising", value: numbers.coach.practice },
                ]}
              />
            </div>
          </div>
          <div className="card">
            <h3>Skills practised</h3>
            {numbers.skills.length ? (
              <Bars rows={numbers.skills.map(({ name, times }) => ({ name, value: times }))} />
            ) : (
              <Nothing>None in this time.</Nothing>
            )}
          </div>
        </section>

        <h2>How it’s doing</h2>
        <section className="cards two">
          <div className="card">
            <h3>Ratings by point of view</h3>
            {numbers.approaches.length ? (
              <Ratings rows={numbers.approaches} />
            ) : (
              <Nothing>No replies were evaluated in this time.</Nothing>
            )}
            <p className="aside">
              {count(numbers.issues, "reply", "replies")} had a practice issue, such as something
              unsafe. “Disagree” counts the people who said a rating was wrong.
            </p>
          </div>
          <div className="card">
            <h3>AI calls</h3>
            {calls ? (
              <>
                <div className="scroll-x">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">For</th>
                        <th scope="col">Calls</th>
                        <th scope="col">Usually takes</th>
                        <th scope="col">Slowest 5%</th>
                        <th scope="col">Failed</th>
                        <th scope="col">Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {numbers.jobs.map((job) => (
                        <tr key={job.job}>
                          <th scope="row">{JOBS[job.job] ?? job.job}</th>
                          <td>{job.calls.toLocaleString("en")}</td>
                          <td>{seconds(job.typicalMs)}</td>
                          <td>{seconds(job.slowMs)}</td>
                          <td>{job.failed}</td>
                          <td>{dollars(job.cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {failed ? (
                  <>
                    <h4>What failed</h4>
                    <Bars
                      rows={numbers.failures.map(({ outcome, times }) => ({
                        name: FAILURES[outcome] ?? "Something else",
                        value: times,
                      }))}
                    />
                  </>
                ) : null}
                <p className="aside">
                  {ownKeys
                    ? `${dollars(ownKeys)} of this was paid by people with their own key. `
                    : ""}
                  {percent(numbers.reused, 1)} of what was sent had been sent just before, and cost
                  a twentieth.
                </p>
              </>
            ) : (
              <Nothing>None in this time.</Nothing>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

const Nothing = ({ children }: { children: string }) => <p className="nothing">{children}</p>;
const Stat = ({ name, value }: { name: string; value: number }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value.toLocaleString("en")}</dd>
  </div>
);

function Ratings({ rows }: { rows: AdminNumbers["approaches"] }) {
  return (
    <>
      <ul className="key">
        <li>
          <i className="deep" />
          Helpful
        </li>
        <li>
          <i className="mid" />
          Mixed
        </li>
        <li>
          <i className="pale" />
          Missed it
        </li>
      </ul>
      <div className="scroll-x">
        <table className="ratings">
          <thead className="visually-hidden">
            <tr>
              <th scope="col">Point of view</th>
              <th scope="col">Helpful, mixed, missed it</th>
              <th scope="col">Disagree</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, helpful, mixed, missed, disagreed }) => {
              const said = `${helpful} helpful, ${mixed} mixed, ${missed} missed it`;
              return (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>
                    <div className="split" role="img" aria-label={said} title={said}>
                      {(
                        [
                          ["deep", helpful],
                          ["mid", mixed],
                          ["pale", missed],
                        ] as const
                      ).map(([shade, n]) =>
                        n ? <i key={shade} className={shade} style={{ flexGrow: n }} /> : null,
                      )}
                    </div>
                  </td>
                  <td>
                    {helpful + mixed + missed}
                    <small>{disagreed ? `${disagreed} disagree` : ""}</small>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The daily limits, in dollars. An empty box is no limit. */
function LimitsForm({
  limits,
  onSaved,
}: {
  limits: AdminNumbers["limits"];
  onSaved: (limits: AdminNumbers["limits"]) => void;
}) {
  const [person, setPerson] = useState(typed(limits.person));
  const [site, setSite] = useState(typed(limits.site));
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const [error, setError] = useState<string | null>(null);
  const changed = person !== typed(limits.person) || site !== typed(limits.site);

  async function save(e: FormEvent) {
    e.preventDefault();
    const next = { person: amount(person), site: amount(site) };
    if (next.person === undefined || next.site === undefined)
      return setError("Type an amount in dollars, like 0.50. Leave it empty for no limit.");
    setError(null);
    setState("saving");
    try {
      const saved = await adminApi.setLimits({ person: next.person, site: next.site });
      onSaved(saved);
      setPerson(typed(saved.person));
      setSite(typed(saved.site));
      setState("saved");
    } catch (err) {
      setError(problem(err));
      setState("");
    }
  }
  const box = (label: string, value: string, set: (value: string) => void) => (
    <label>
      <span>{label}</span>
      <span className="money">
        <input
          inputMode="decimal"
          size={6}
          placeholder="No limit"
          value={value}
          onChange={(e) => {
            set(e.target.value);
            setState("");
          }}
        />
      </span>
    </label>
  );
  return (
    <form className="limits" onSubmit={(e) => void save(e)}>
      {box("Each person, a day", person, setPerson)}
      {box("The whole site, a day", site, setSite)}
      {changed || state === "saving" ? (
        <button className="small-btn main" type="submit" disabled={state === "saving"}>
          Save
        </button>
      ) : state === "saved" ? (
        <span className="saved" role="status">
          Saved
        </span>
      ) : null}
      {error ? (
        <p className="row-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
