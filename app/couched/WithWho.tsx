/** Who to practise with: anyone, someone you describe, or one of your own patients. */
import { useId } from "react";

import type { PatientSummary, SceneWith } from "./api";
import { firstName } from "./names";

export interface With {
  /** In their words. */
  who: string;
  /** One of their patients, instead. */
  patient: Pick<PatientSummary, "id" | "name" | "oneLine"> | null;
}

export const ANYONE: With = { who: "", patient: null };

export const asAsked = ({ who, patient }: With): NonNullable<SceneWith> =>
  patient ? { who: null, patientId: patient.id } : { who: who.trim() || null, patientId: null };

/** As many of their patients as are offered at once. */
const OFFERED = 3;

export function WithWho({
  value,
  patients,
  onChange,
}: {
  value: With;
  patients: PatientSummary[];
  onChange: (value: With) => void;
}) {
  const id = useId();
  const { who, patient } = value;
  const typed = who.trim().toLowerCase();
  const offered = patients
    .filter(({ name }) => !typed || name.toLowerCase().includes(typed))
    .slice(0, OFFERED);
  return (
    <div className="field with-who">
      {patient ? <span>With</span> : <label htmlFor={id}>With</label>}
      {patient ? (
        <>
          <button className="with-them" type="button" onClick={() => onChange(ANYONE)}>
            <b>{patient.name}</b> {patient.oneLine}{" "}
            <span className="visually-hidden">Choose someone else</span>
            <i aria-hidden="true">×</i>
          </button>
          <small>
            Made up for practice. It won&rsquo;t change {firstName(patient.name)} or your sessions.
          </small>
        </>
      ) : (
        <>
          <input
            id={id}
            type="text"
            maxLength={300}
            autoComplete="off"
            value={who}
            placeholder="Anyone, or describe them"
            onChange={(e) => onChange({ who: e.target.value, patient: null })}
          />
          {offered.length ? (
            <div className="with-yours" role="group" aria-label="One of your patients">
              <small>Or yours:</small>
              {offered.map((one) => (
                <button
                  key={one.id}
                  className="small-btn"
                  type="button"
                  onClick={() => onChange({ who: "", patient: one })}
                >
                  {one.name}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
