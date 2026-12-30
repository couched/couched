/** One of your patients. A click opens their latest session; what else can be done is there, under ⋯. */
import type { PatientSummary } from "./api";
import { initialOf } from "./names";
import { matches } from "./search";
import { palette } from "./session-view";

interface Props {
  patient: PatientSummary;
  /** What was searched for: if it was found in why they came, that is what the row says. */
  query: string;
  /** Something is being answered or made at home. */
  busy: boolean;
  onOpen: (patient: PatientSummary) => void;
}

export function PatientRow({ patient, query, busy, onOpen }: Props) {
  return (
    <li className={`pat-row ${palette(patient.id)}`}>
      <button className="pat-name" type="button" disabled={busy} onClick={() => onOpen(patient)}>
        <span className="avatar" aria-hidden="true">
          {initialOf(patient.name)}
        </span>
        <span className="who-is">
          <b>{patient.name}</b>
          <span>
            {matches(query, patient.name, patient.oneLine)
              ? patient.oneLine
              : `Came about ${patient.cameAbout}`}
          </span>
        </span>
        {patient.openSessionId ? (
          <small>In session</small>
        ) : patient.stopped ? (
          <small>Stopped coming</small>
        ) : null}
      </button>
    </li>
  );
}
