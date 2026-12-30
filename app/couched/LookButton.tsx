/** How Couched looks, changed while you watch: the page behind is the preview. */
import { type ReactNode, useEffect, useRef, useState } from "react";

import {
  BACKDROP_NAME,
  BACKDROPS,
  CORNERS,
  type Corners,
  type Font,
  FONTS,
  type Look,
  loadLook,
  paint,
  SIZES,
  START,
  surprise,
  THEMES,
  wear,
} from "./look";
import { useDismiss } from "./use-dismiss";

const ACCENTS = [
  "#7c74ff",
  "#4c9dff",
  "#2fc4b2",
  "#4cc36a",
  "#e8b931",
  "#ff8a4c",
  "#ff5f7e",
  "#d56bff",
];
const same = (one: Look, other: Look) =>
  (Object.keys(START) as (keyof Look)[]).every((part) => one[part] === other[part]);

export function LookButton() {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<Look>(START);
  const holder = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), holder, { focus: true });
  useEffect(() => setLook(loadLook()), []);

  function change(part: Partial<Look>) {
    const next = { ...look, ...part };
    setLook(next);
    wear(next);
  }

  const colours = open ? paint(look) : null;
  return (
    <div className="acct" ref={holder}>
      <button
        className="me"
        type="button"
        aria-label="Look: colours, font and more"
        title="Look"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg aria-hidden="true">
          <use href="#i-look" />
        </svg>
      </button>
      {open ? (
        <section className="menu look" aria-label="Look">
          <header>
            <h2>Look</h2>
            <button className="small-btn" type="button" onClick={() => change(surprise(look.size))}>
              Surprise me
            </button>
            {same(look, START) ? null : (
              <button className="small-btn" type="button" onClick={() => change(START)}>
                Reset
              </button>
            )}
            <button
              className="look-close"
              type="button"
              aria-label="Close"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </header>

          <div className="look-parts">
            <Part name="Theme">
              <div className="themes">
                {THEMES.map(({ name, bg, accent }) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={look.bg === bg && look.accent === accent}
                    onClick={() => change({ bg, accent })}
                  >
                    <Swatch bg={bg} accent={accent} />
                    {name}
                  </button>
                ))}
              </div>
            </Part>

            <Part name="Your own colours">
              <div className="own-colour" role="group" aria-label="Background">
                <span>Background</span>
                <Picker value={look.bg} onPick={(bg) => change({ bg })} />
              </div>
              <div className="own-colour" role="group" aria-label="Accent">
                <span>Accent</span>
                <div className="accents">
                  <button
                    className="none"
                    type="button"
                    aria-label="No accent"
                    title="None"
                    aria-pressed={!look.accent}
                    onClick={() => change({ accent: null })}
                  />
                  {ACCENTS.map((accent) => (
                    <button
                      key={accent}
                      type="button"
                      aria-label={`Accent ${accent}`}
                      aria-pressed={look.accent === accent}
                      style={{ background: accent }}
                      onClick={() => change({ accent })}
                    />
                  ))}
                  <Picker
                    label="Any accent"
                    value={look.accent ?? colours!["--c1"]!}
                    onPick={(accent) => change({ accent })}
                  />
                </div>
              </div>
            </Part>

            <Part name="Font">
              <div className="fonts">
                {(Object.keys(FONTS) as Font[]).map((font) => (
                  <button
                    key={font}
                    type="button"
                    aria-pressed={look.font === font}
                    style={{ fontFamily: FONTS[font].stack }}
                    onClick={() => change({ font })}
                  >
                    <b aria-hidden="true">Aa</b>
                    {FONTS[font].name}
                  </button>
                ))}
              </div>
            </Part>

            <Part name="Text size">
              <label className="size">
                <span aria-hidden="true">A</span>
                <input
                  type="range"
                  aria-label="Text size"
                  aria-valuetext={`${Math.round(look.size * 100)}%`}
                  min={SIZES.min}
                  max={SIZES.max}
                  step={SIZES.step}
                  value={look.size}
                  onChange={(event) => change({ size: Number(event.target.value) })}
                />
                <span aria-hidden="true">A</span>
              </label>
            </Part>

            <Part name="Corners">
              <Choice
                options={(Object.keys(CORNERS) as Corners[]).map((id) => ({
                  id,
                  name: CORNERS[id].name,
                }))}
                value={look.corners}
                onPick={(corners) => change({ corners })}
              />
            </Part>

            <Part name="Backdrop">
              <Choice
                options={BACKDROPS.map((id) => ({ id, name: BACKDROP_NAME[id] }))}
                value={look.backdrop}
                onPick={(backdrop) => change({ backdrop })}
              />
            </Part>
          </div>
        </section>
      ) : null}
    </div>
  );
}

const Part = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="look-part" role="group" aria-label={name}>
    <h3>{name}</h3>
    {children}
  </div>
);

/** A theme as a small page: a message, an answer and a button. */
function Swatch({ bg, accent }: { bg: string; accent: string | null }) {
  const colours = paint({ bg, accent });
  return (
    <span className="swatch" style={colours} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

const Picker = ({
  value,
  label,
  onPick,
}: {
  value: string;
  label?: string;
  onPick: (colour: string) => void;
}) => (
  <span className="picker-dot" style={{ background: label ? undefined : value }}>
    <input
      type="color"
      aria-label={label}
      title={label}
      value={value}
      onChange={(event) => onPick(event.target.value)}
    />
  </span>
);

function Choice<T extends string>({
  options,
  value,
  onPick,
}: {
  options: { id: T; name: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <div className="choice">
      {options.map(({ id, name }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
