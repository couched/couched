/** Everyone with an account, whoever was here last first. Open one to change their limit or pause them. */
import { type FormEvent, Fragment, useEffect, useEffectEvent, useRef, useState } from "react";

import { dollars } from "../../server/domain/spending";
import { problem } from "../couched/api";
import { adminApi, type Person } from "./api";
import { ago, amount, typed } from "./chart";

export function People({ limit }: { /** Everyone's daily limit. */ limit: number | null }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  async function load(from: number) {
    const mine = ++latest.current;
    try {
      const found = await adminApi.people(search, from);
      if (mine !== latest.current) return;
      setPeople((now) =>
        from
          ? [
              ...(now ?? []),
              ...found.people.filter(({ email }) => !now?.some((one) => one.email === email)),
            ]
          : found.people,
      );
      if (found.people.length || !from) setTotal(found.total);
      setError(null);
    } catch (err) {
      if (mine === latest.current) setError(problem(err));
    }
  }
  const find = useEffectEvent(() => {
    const wait = setTimeout(() => void load(0), people ? 250 : 0);
    return () => clearTimeout(wait);
  });
  useEffect(() => find(), [search]);

  return (
    <section className="people" aria-labelledby="people-title">
      <header>
        <h2 id="people-title">People</h2>
        <input
          type="search"
          aria-label="Search by email"
          placeholder="Search by email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </header>
      {error ? (
        <p className="row-error" role="alert">
          {error}
        </p>
      ) : null}
      {people && !people.length ? (
        <p className="nothing">{search ? "Nobody with that email." : "Nobody yet."}</p>
      ) : null}
      {people?.length ? (
        <div className="card scroll-x">
          <table>
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Last here</th>
                <th scope="col">Joined</th>
                <th scope="col">Sessions</th>
                <th scope="col">Today</th>
                <th scope="col">In all</th>
              </tr>
            </thead>
            <tbody>
              {people.map((person) => {
                const { email, seen, joined, sessions, spentToday, spent, ownKey, paused } = person;
                const reached =
                  !ownKey &&
                  (person.limit ?? limit) !== null &&
                  spentToday >= (person.limit ?? limit)!;
                return (
                  <Fragment key={email}>
                    <tr className={open === email ? "open" : ""}>
                      <th scope="row">
                        <button
                          type="button"
                          aria-expanded={open === email}
                          onClick={() => setOpen(open === email ? null : email)}
                        >
                          {email}
                        </button>
                        {paused ? <em>Paused</em> : null}
                        {ownKey ? <em>Own key</em> : null}
                        {reached ? <em>At the limit</em> : null}
                        {person.limit !== null ? <em>{dollars(person.limit)} a day</em> : null}
                      </th>
                      <td>{seen ? ago(seen) : "Never used it"}</td>
                      <td>{ago(joined)}</td>
                      <td>{sessions}</td>
                      <td>{dollars(spentToday)}</td>
                      <td>{dollars(spent)}</td>
                    </tr>
                    {open === email ? (
                      <tr className="edit">
                        <td colSpan={6}>
                          <PersonForm
                            person={person}
                            everyone={limit}
                            onSaved={(saved) =>
                              setPeople(
                                (now) =>
                                  now &&
                                  now.map((one) =>
                                    one.email === email ? { ...one, ...saved } : one,
                                  ),
                              )
                            }
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {people && people.length < total ? (
        <button className="ghost" type="button" onClick={() => void load(people.length)}>
          Show more of {total.toLocaleString("en")}
        </button>
      ) : null}
    </section>
  );
}

function PersonForm({
  person,
  everyone,
  onSaved,
}: {
  person: Person;
  everyone: number | null;
  onSaved: (saved: { limit: number | null; paused: boolean }) => void;
}) {
  const [value, setValue] = useState(typed(person.limit));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(limit: number | null, paused: boolean) {
    setSaving(true);
    setError(null);
    try {
      onSaved(await adminApi.setPerson(person.email, limit, paused));
    } catch (err) {
      setError(problem(err));
    }
    setSaving(false);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const limit = amount(value);
    if (limit === undefined) return setError("Type an amount in dollars, like 0.50.");
    void save(limit, person.paused);
  }
  return (
    <form onSubmit={submit}>
      <label>
        <span>Their own daily limit</span>
        <span className="money">
          <input
            inputMode="decimal"
            size={9}
            placeholder={everyone === null ? "None" : typed(everyone)}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </span>
      </label>
      {value !== typed(person.limit) ? (
        <button className="small-btn main" type="submit" disabled={saving}>
          Save
        </button>
      ) : null}
      <button
        className={`small-btn${person.paused ? "" : " danger"}`}
        type="button"
        disabled={saving}
        onClick={() => void save(person.limit, !person.paused)}
      >
        {person.paused ? "Let them back in" : "Pause this account"}
      </button>
      <p className="aside">
        {person.paused
          ? "They can log in and read, but nothing that needs AI works."
          : "Leave it empty for the same limit as everyone. Pausing stops everything that needs AI, with their own key too."}
      </p>
      {error ? (
        <p className="row-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
