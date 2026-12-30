/** Choosing what to practise, and with whom. Picking one says what it is; nothing is written until you press Start. */
import { useEffect, useRef, useState } from "react";

import type { OwnSkill as OwnSkillData, PatientSummary, Skill } from "./api";
import { OwnSkill } from "./OwnSkill";
import { ANYONE, type With, WithWho } from "./WithWho";

interface Props {
  skills: Skill[] | null;
  /** Skills written before, latest first. */
  written: OwnSkillData[];
  /** Already picked, from feedback or the Coach. */
  picked: string | null;
  /** Theirs, latest first, to practise with. */
  patients: PatientSummary[];
  onStart: (skill: string | OwnSkillData | null, withWho: With) => void;
}

const ANY = "any";
const OWN = "own";

export function SkillPicker({ skills, written, picked, patients, onStart }: Props) {
  const [open, setOpen] = useState<string | null>(picked);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(picked), [picked]);
  useEffect(() => {
    if (open)
      list.current
        ?.querySelector('[aria-expanded="true"]')
        ?.parentElement?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open, skills]);

  const row = (
    id: string,
    name: string,
    tag: string | null,
    about: string,
    chosen: string | OwnSkillData | null,
  ) => (
    <li key={id} className={open === id ? "open" : undefined}>
      <button
        type="button"
        aria-expanded={open === id}
        onClick={() => setOpen((now) => (now === id ? null : id))}
      >
        <b>{name}</b>
        {tag ? <span>{tag}</span> : null}
      </button>
      {open === id ? (
        <Picked
          about={about}
          before={typeof chosen === "object" ? (chosen?.who ?? "") : ""}
          patients={patients}
          onStart={(withWho) => onStart(chosen, withWho)}
        />
      ) : null}
    </li>
  );
  const pickInstead = (id: string) => setOpen(id);

  return (
    <div className="picker" ref={list}>
      <p className="picker-lead">
        You meet someone at one moment of a session, and reply. What do you want to practise?
      </p>
      {skills ? (
        <ul>
          {row(
            ANY,
            "Any skill",
            "A surprise",
            "You find out which skill it was after you answer.",
            null,
          )}
          <li className={open === OWN ? "open" : undefined}>
            <button
              type="button"
              aria-expanded={open === OWN}
              onClick={() => setOpen((now) => (now === OWN ? null : OWN))}
            >
              <b>Your own skill</b>
              <span>Describe it yourself</span>
            </button>
            {open === OWN ? (
              <OwnSkill
                skills={skills}
                patients={patients}
                onStart={onStart}
                onSkill={pickInstead}
              />
            ) : null}
          </li>
          {skills.map((skill) =>
            row(
              skill.id,
              skill.name,
              skill.timesSuggested ? "Suggested by your feedback" : null,
              skill.about,
              skill.id,
            ),
          )}
          {written.map((own) =>
            row(
              `${OWN}:${own.name}`,
              own.name,
              "Yours",
              own.good ? `A good reply would: ${own.good}` : "You only see how they react.",
              own,
            ),
          )}
        </ul>
      ) : (
        <p className="room-note">
          <span className="shim">One moment…</span>
        </p>
      )}
    </div>
  );
}

/** What it is, who with, and Start. */
function Picked({
  about,
  before,
  patients,
  onStart,
}: {
  about: string;
  /** Who it was with the last time, for a skill of their own. */
  before: string;
  patients: PatientSummary[];
  onStart: (withWho: With) => void;
}) {
  const [withWho, setWithWho] = useState<With>({ ...ANYONE, who: before });
  return (
    <form
      className="enter"
      onSubmit={(e) => {
        e.preventDefault();
        onStart(withWho);
      }}
    >
      <p>{about}</p>
      <WithWho value={withWho} patients={patients} onChange={setWithWho} />
      <button className="btn" type="submit">
        Start
      </button>
    </form>
  );
}
