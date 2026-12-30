/**
 * Every table in the database, to look through and never to change. Couched's
 * own come first; the framework's are folded away. Passwords, sign-in tokens
 * and keys never leave the server (server/usage/data.ts).
 */
import { Fragment, useEffect, useEffectEvent, useRef, useState } from "react";

import { ROWS } from "../../server/domain/data-columns";
import { problem } from "../couched/api";
import { Icons } from "../couched/Icons";
import { AdminBar, notForThem } from "./AdminBar";
import { adminApi, type TablePage, type TableRow } from "./api";

const FIRST = "patients";
/** The table is in the address, so a reload stays on it. */
const asked = () =>
  typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("table");

export default function DataPage() {
  const [tables, setTables] = useState<TableRow[] | null>(null);
  const [table, setTable] = useState(FIRST);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const wanted = asked();
    adminApi.tables().then(
      ({ tables: found }) => {
        if (found.some(({ name }) => name === wanted)) setTable(wanted!);
        setTables(found);
      },
      (err: unknown) => {
        if (notForThem(err)) return window.location.replace("/");
        setError(problem(err));
      },
    );
  }, []);

  function pick(name: string) {
    setTable(name);
    window.history.replaceState(window.history.state, "", `?table=${encodeURIComponent(name)}`);
  }

  const names = (ours: boolean) => (
    <ul>
      {tables
        ?.filter((one) => one.ours === ours)
        .map(({ name, rows }) => (
          <li key={name}>
            <button type="button" aria-pressed={name === table} onClick={() => pick(name)}>
              <span>{name}</span>
              {rows ? <small>{rows.toLocaleString("en")}</small> : null}
            </button>
          </li>
        ))}
    </ul>
  );

  return (
    <div className="admin quiet">
      <Icons />
      {error ? (
        <main className="admin-wait">
          <p role="alert">{error}</p>
        </main>
      ) : tables ? (
        <>
          <div className="glow" aria-hidden="true" />
          <AdminBar at="data" />
          <main className="data">
            <nav className="card data-tables" aria-label="Tables">
              <h2>Couched</h2>
              {names(true)}
              <details open={!tables.find(({ name }) => name === table)?.ours}>
                <summary>Agent Native’s own</summary>
                {names(false)}
              </details>
            </nav>
            {/* The same list, for a narrow screen. */}
            <select
              className="data-pick"
              aria-label="Table"
              value={table}
              onChange={(event) => pick(event.target.value)}
            >
              {[true, false].map((ours) => (
                <optgroup key={String(ours)} label={ours ? "Couched" : "Agent Native’s own"}>
                  {tables
                    .filter((one) => one.ours === ours)
                    .map(({ name }) => (
                      <option key={name}>{name}</option>
                    ))}
                </optgroup>
              ))}
            </select>
            <Rows key={table} table={table} />
          </main>
        </>
      ) : null}
    </div>
  );
}

function Rows({ table }: { table: string }) {
  const [page, setPage] = useState<TablePage | null>(null);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  async function load(start: number) {
    const mine = ++latest.current;
    try {
      const found = await adminApi.table(table, search, start);
      if (mine !== latest.current) return;
      setPage(found);
      setFrom(start);
      setOpen(null);
      setError(null);
    } catch (err) {
      if (mine === latest.current) setError(problem(err));
    }
  }
  const find = useEffectEvent(() => {
    const wait = setTimeout(() => void load(0), page ? 250 : 0);
    return () => clearTimeout(wait);
  });
  useEffect(() => find(), [search]);

  const shown = page?.columns.filter((column) => column.shown) ?? [];
  const kept = page?.columns.filter((column) => !column.shown).map(({ name }) => name) ?? [];
  const last = page ? from + page.rows.length : 0;
  return (
    <section className="data-rows" aria-labelledby="data-title">
      <header>
        <h1 id="data-title">{table}</h1>
        <input
          type="search"
          aria-label={`Search ${table}`}
          placeholder="Search"
          maxLength={200}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </header>
      {error ? (
        <p className="row-error" role="alert">
          {error}
        </p>
      ) : null}
      {page && !page.rows.length ? (
        <p className="nothing">{search.trim() ? "Nothing with that in it." : "Empty."}</p>
      ) : null}
      {page?.rows.length ? (
        <>
          <div className="card scroll-x">
            <table>
              <thead>
                <tr>
                  {shown.map(({ name }) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.rows.map((cells, n) => (
                  <Fragment key={from + n}>
                    <tr className={open === n ? "open" : ""}>
                      {cells.map((cell, at) =>
                        at ? (
                          <td key={shown[at]!.name}>{brief(cell)}</td>
                        ) : (
                          <th key={shown[at]!.name} scope="row">
                            <button
                              type="button"
                              aria-expanded={open === n}
                              onClick={() => setOpen(open === n ? null : n)}
                            >
                              {brief(cell) || "Open"}
                            </button>
                          </th>
                        ),
                      )}
                    </tr>
                    {open === n ? (
                      <tr className="whole">
                        <td colSpan={cells.length}>
                          <dl>
                            {cells.map((cell, at) => (
                              <div key={shown[at]!.name}>
                                <dt>{shown[at]!.name}</dt>
                                <dd>
                                  <pre>{cell === null ? "null" : laidOut(cell)}</pre>
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="data-pages">
            <span role="status">
              {from + 1}–{last} of {page.total.toLocaleString("en")}
            </span>
            <button
              className="small-btn"
              type="button"
              disabled={!from}
              onClick={() => void load(Math.max(0, from - ROWS))}
            >
              Newer
            </button>
            <button
              className="small-btn"
              type="button"
              disabled={last >= page.total}
              onClick={() => void load(from + ROWS)}
            >
              Older
            </button>
          </div>
        </>
      ) : null}
      {kept.length ? <p className="aside">Not shown: {kept.join(", ")}.</p> : null}
    </section>
  );
}

/** Enough to tell rows apart; the whole of it is a click away. */
const brief = (cell: string | null) => {
  if (!cell) return "";
  if (/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(cell)) return `${cell.slice(0, 8)}…`;
  return cell.length > 60 ? `${cell.slice(0, 57).trimEnd()}…` : cell;
};

/** JSON on lines of its own; anything else as it is. */
function laidOut(cell: string): string {
  if (!/^[[{]/.test(cell)) return cell;
  try {
    return JSON.stringify(JSON.parse(cell), null, 2);
  } catch {
    return cell;
  }
}
