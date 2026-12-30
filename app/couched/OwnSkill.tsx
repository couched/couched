/** A skill in your own words: say what you want to practise and with whom, check what a good reply would do, then start. */
import { useState } from "react";

import {
  api,
  type DraftedSkill,
  type OwnSkill as OwnSkillData,
  type PatientSummary,
  problem,
  type Skill,
} from "./api";
import { GrowingText } from "./GrowingText";
import { ANYONE, asAsked, type With, WithWho } from "./WithWho";

export function OwnSkill({
  skills,
  patients,
  onStart,
  onSkill,
}: {
  skills: Skill[];
  patients: PatientSummary[];
  onStart: (skill: OwnSkillData, withWho: With) => void;
  onSkill: (id: string) => void;
}) {
  const [wish, setWish] = useState("");
  const [withWho, setWithWho] = useState<With>(ANYONE);
  /** `guess` is who their words were about, put in when they hadn't said who with. */
  const [draft, setDraft] = useState<{ name: string; good: string; guess: With } | null>(null);
  const [refused, setRefused] = useState<Extract<DraftedSkill, { ok: false }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const instead = refused ? skills.find((skill) => skill.id === refused.instead) : undefined;

  async function write() {
    if (busy || wish.trim().length < 2) return;
    setBusy(true);
    setError(null);
    setRefused(null);
    try {
      const made = await api.draftSkill(wish.trim());
      if (made.ok) {
        const guess: With = { who: made.who ?? "", patient: null };
        setDraft({ name: made.name, good: made.good, guess });
        setWithWho((now) => (now.patient || now.who.trim() ? now : guess));
      } else setRefused(made);
    } catch (err) {
      setError(problem(err));
    } finally {
      setBusy(false);
    }
  }

  /** Without a standard, only their reaction is shown. */
  const start = (good: string | null) => {
    if (draft) onStart({ name: draft.name, good, who: asAsked(withWho).who }, withWho);
  };

  return (
    <form
      className="own-skill enter"
      onSubmit={(e) => {
        e.preventDefault();
        if (!draft) void write();
        else if (draft.good.trim()) start(draft.good.trim());
      }}
    >
      <label className="field">
        <span>What do you want to practise?</span>
        <GrowingText
          rows={2}
          maxLength={400}
          autoFocus
          value={wish}
          placeholder="e.g. ending therapy well"
          onChange={(e) => {
            setWish(e.target.value);
            if (withWho === draft?.guess) setWithWho(ANYONE);
            setDraft(null);
            setRefused(null);
          }}
        />
      </label>
      {refused ? (
        <div className="own-refused" role="alert">
          <p>{refused.why}</p>
          {instead ? (
            <button className="small-btn" type="button" onClick={() => onSkill(instead.id)}>
              Practise &ldquo;{instead.name}&rdquo;
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <WithWho value={withWho} patients={patients} onChange={setWithWho} />
      {draft ? (
        <>
          <label className="field enter">
            <span>A good reply would:</span>
            <GrowingText
              rows={3}
              maxLength={600}
              value={draft.good}
              onChange={(e) => setDraft({ ...draft, good: e.target.value })}
            />
            <small>Change anything. Your replies are judged on this.</small>
          </label>
          <div className="own-acts">
            <button className="btn" type="submit" disabled={!draft.good.trim()}>
              Start
            </button>
            <button className="ghost" type="button" onClick={() => start(null)}>
              Just show their reaction
            </button>
          </div>
        </>
      ) : (
        <div className="own-acts">
          <button className="btn" type="submit" disabled={busy || wish.trim().length < 2}>
            {busy ? <span className="shim">One moment…</span> : "Continue"}
          </button>
        </div>
      )}
    </form>
  );
}
