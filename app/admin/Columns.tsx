/** One column a day. Point at one, or use the arrow keys, to read it; the same numbers are in the table below. */
import { type KeyboardEvent, useState } from "react";

import { longDay, roundTop, shortDay } from "./chart";

export interface Series {
  name: string;
  /** 1 or 2: the colour it always has. */
  tone: 1 | 2;
  values: number[];
}

interface Props {
  title: string;
  /** What it adds up to over the whole time. */
  sum: string;
  days: string[];
  series: Series[];
  show?: (value: number) => string;
  /** The values are things you count, not amounts. */
  whole?: boolean;
}

export function Columns({ title, sum, days, series, show = String, whole = true }: Props) {
  const [at, setAt] = useState<number | null>(null);
  const totals = days.map((_, n) => series.reduce((all, { values }) => all + (values[n] ?? 0), 0));
  const top = roundTop(Math.max(...totals), whole);
  const last = days.length - 1;

  function onKey(e: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (!step) return;
    e.preventDefault();
    setAt((now) => Math.min(last, Math.max(0, (now ?? (step > 0 ? -1 : last + 1)) + step)));
  }

  return (
    <figure className="chart">
      <figcaption>
        <h3>{title}</h3>
        <b>{sum}</b>
      </figcaption>
      {series.length > 1 ? (
        <ul className="key">
          {series.map(({ name, tone }) => (
            <li key={name}>
              <i className={`tone-${tone}`} />
              {name}
            </li>
          ))}
        </ul>
      ) : null}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrows read each day */}
      <div
        className="plot"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard has to be able to get in
        tabIndex={0}
        role="group"
        aria-label={`${title}. Use the left and right arrows to read each day.`}
        onKeyDown={onKey}
        onBlur={() => setAt(null)}
        onPointerLeave={() => setAt(null)}
      >
        {[1, 0.5, 0].map((part) => (
          <span key={part} className="grid" style={{ bottom: `${part * 100}%` }}>
            <small>{show(top * part)}</small>
          </span>
        ))}
        <div className={`columns${days.length > 31 ? " many" : ""}`}>
          {days.map((day, n) => (
            <div
              key={day}
              className={at === n ? "on" : ""}
              onPointerEnter={() => setAt(n)}
              onPointerDown={() => setAt(n)}
            >
              <span style={{ height: `${(totals[n]! / top) * 100}%` }}>
                {[...series]
                  .reverse()
                  .map(({ name, tone, values }) =>
                    values[n] ? (
                      <i
                        key={name}
                        className={`tone-${tone}`}
                        style={{ flexGrow: (values[n] / totals[n]!) * 100 }}
                      />
                    ) : null,
                  )}
              </span>
            </div>
          ))}
        </div>
        {at === null ? null : (
          <div
            className="tip"
            role="status"
            style={
              at > last / 2
                ? { right: `${((last - at + 1) / (last + 1)) * 100}%` }
                : { left: `${((at + 1) / (last + 1)) * 100}%` }
            }
          >
            <span>{longDay(days[at]!)}</span>
            {series.map(({ name, tone, values }) => (
              <p key={name}>
                <i className={`tone-${tone}`} />
                <b>{show(values[at] ?? 0)}</b> {name}
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="dates" aria-hidden="true">
        <span>{shortDay(days[0]!)}</span>
        <span>{shortDay(days[Math.floor(last / 2)]!)}</span>
        <span>Today</span>
      </div>
      <details>
        <summary>Table</summary>
        <div className="scroll-x">
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {series.map(({ name }) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days
                .map((day, n) => (
                  <tr key={day}>
                    <th scope="row">{shortDay(day)}</th>
                    {series.map(({ name, values }) => (
                      <td key={name}>{show(values[n] ?? 0)}</td>
                    ))}
                  </tr>
                ))
                .reverse()}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Names with a bar each. The number is the first thing; `note` says it another way. */
export function Bars({
  rows,
  of,
}: {
  rows: { name: string; value: number; note?: string }[];
  /** The full width; the largest value if left out. */ of?: number;
}) {
  const full = of ?? Math.max(1, ...rows.map(({ value }) => value));
  return (
    <ul className="bars">
      {rows.map(({ name, value, note }) => (
        <li key={name}>
          <span>{name}</span>
          <b>
            {value}
            {note ? <small>{note}</small> : null}
          </b>
          <i style={{ width: `${(value / full) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}
