/**
 * When there's no AI left for today: when it's back, and the two ways to go on
 * now. The same card, opened from the account menu, is where their own Claude
 * key lives.
 */
import { type FormEvent, type ReactNode, useState } from "react";

import { dollars } from "../../server/domain/spending";
import { api, type OutOfAi, problem, type Use } from "./api";
import { Dialog } from "./Dialog";
import { Meter } from "./Meter";
import { REPOSITORY } from "./repository";

const KEYS = "https://platform.claude.com/keys/api-keys";
const SPEND_LIMITS = "https://platform.claude.com/spending/spend-limits";

/** Why the card is open: they ran out, or they asked for it in the menu. */
export type CardFor = { why: OutOfAi; message: string } | { why: "key"; message: "" };

const Away = ({ to, children }: { to: string; children: ReactNode }) => (
  <a href={to} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);

/** "at 02:00", or "tomorrow at 02:00". */
export function backAt(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const time = then.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return then.toDateString() === now.toDateString() ? `at ${time}` : `tomorrow at ${time}`;
}

/** When what Couched runs on is back, from "… until 4:20pm UTC. …": on their own clock when it's a plain time. */
export function backFrom(message: string, now = new Date()): string {
  const until = /until (.+?)\. Nothing/.exec(message)?.[1];
  if (!until) return "later";
  const [, hour, minutes = "0", half] = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm) UTC$/i.exec(until) ?? [];
  if (!hour) return `from ${until}`;
  const then = new Date(now);
  then.setUTCHours(
    (Number(hour) % 12) + (half!.toLowerCase() === "pm" ? 12 : 0),
    Number(minutes),
    0,
    0,
  );
  if (then < now) then.setUTCDate(then.getUTCDate() + 1);
  return backAt(then.toISOString(), now);
}

export function OutOfAiCard({
  card,
  use,
  onUse,
  onClose,
}: {
  card: CardFor;
  use: Use | null;
  onUse: (use: Use) => void;
  onClose: () => void;
}) {
  /** The key was just accepted. */
  const [works, setWorks] = useState(false);
  const [changing, setChanging] = useState(false);

  const { why } = card;
  const back = use ? backAt(use.backAt) : "after midnight UTC";
  const key = use?.ownKey ?? null;
  const ranOut = why === "limit" || why === "site_limit" || why === "model_limit";
  const [title, lead] = works
    ? [
        "Your key works",
        "Couched uses it from now on, so there’s no daily limit. Carry on where you were.",
      ]
    : why === "limit"
      ? [
          "That’s today’s free AI",
          `Everyone gets some each day${use?.limit ? `: ${dollars(use.limit)} worth` : ""}. There’s more ${back}. What you were doing is still here.`,
        ]
      : why === "site_limit"
        ? [
            "Couched is out of AI for today",
            `The free AI is shared by everyone, and it’s all been used. There’s more ${back}. What you were doing is still here.`,
          ]
        : why === "model_limit"
          ? [
              "Couched is out of AI for now",
              `The AI it runs on has reached its limit. There’s more ${backFrom(card.message)}. What you were doing is still here.`,
            ]
          : why === "own_key"
            ? ["Your Claude key stopped working", card.message]
            : key
              ? [
                  "Your Claude key",
                  `Couched uses the key ending in ${key.ending}. Here it has cost you ${dollars(key.month)} this month.`,
                ]
              : [
                  "Your Claude key",
                  "With your own key there’s no daily limit. You pay Anthropic for what you use; a whole session costs well under a dollar.",
                ];
  const asks = !works && (!key || changing || why === "own_key");

  return (
    <Dialog className="over-card" labelledBy="out-title" onClose={onClose}>
      <div>
        <button className="look-close" type="button" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <h2 id="out-title">{title}</h2>
        <p className="out-lead">{lead}</p>
        {asks ? (
          <section>
            {why === "key" ? null : (
              <h3>
                {why === "own_key" ? "Use another key" : "Go on now with your own Claude key"}
              </h3>
            )}
            <ol>
              <li>
                <Away to={KEYS}>Create a key</Away> in the Claude Console.
              </li>
              <li>
                <Away to={SPEND_LIMITS}>Set a monthly spend limit</Away> there, so it can never cost
                more than you want.
              </li>
              <li>Paste the key here.</li>
            </ol>
            <KeyForm
              onSaved={(now) => {
                onUse(now);
                setWorks(true);
                setChanging(false);
              }}
            />
          </section>
        ) : null}
        {ranOut ? (
          works ? null : (
            <section>
              <h3>Or run it on your own computer</h3>
              <p>
                It’s free and open source, with no daily limit. There it can use your Claude
                subscription, or a key.{" "}
                {REPOSITORY ? (
                  <Away to={REPOSITORY}>How to, on GitHub</Away>
                ) : (
                  "The steps are on GitHub."
                )}
              </p>
            </section>
          )
        ) : null}
        <footer>
          {works ? (
            <button className="btn" type="button" autoFocus onClick={onClose}>
              Carry on
            </button>
          ) : null}
          {!works && key ? (
            <RemoveKey
              onRemoved={(now) => {
                onUse(now);
                if (why === "own_key") onClose();
              }}
            />
          ) : null}
          {!works && key && !asks ? (
            <button className="ghost" type="button" onClick={() => setChanging(true)}>
              Use another key
            </button>
          ) : null}
          {!works && ranOut ? (
            <button className="ghost" type="button" onClick={onClose}>
              I’ll come back
            </button>
          ) : null}
        </footer>
      </div>
    </Dialog>
  );
}

function KeyForm({ onSaved }: { onSaved: (use: Use) => void }) {
  const [key, setKey] = useState("");
  const [trying, setTrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!key.trim() || trying) return;
    setTrying(true);
    setError(null);
    try {
      onSaved(await api.saveKey(key.trim()));
    } catch (err) {
      setError(problem(err));
      setTrying(false);
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)}>
      <label className="visually-hidden" htmlFor="own-key">
        Your Claude key
      </label>
      {/* Not a password field: browsers would offer to save it, or to fill in the one for Couched. */}
      <input
        id="own-key"
        className="secret"
        type="text"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="sk-ant-…"
        value={key}
        disabled={trying}
        onChange={(e) => setKey(e.target.value)}
      />
      <button className="btn" type="submit" disabled={trying || !key.trim()}>
        {trying ? "Trying it…" : "Use this key"}
      </button>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : (
        <p className="fine">
          It’s tried with one tiny message, then kept encrypted. It’s never shown again, and you can
          remove it whenever you like.
        </p>
      )}
    </form>
  );
}

function RemoveKey({ onRemoved }: { onRemoved: (use: Use) => void }) {
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = () => {
    setError(null);
    void api.removeKey().then(onRemoved, (err: unknown) => setError(problem(err)));
  };
  if (error)
    return (
      <>
        <p className="field-error" role="alert">
          {error}
        </p>
        <button className="ghost" type="button" onClick={remove}>
          Try again
        </button>
      </>
    );
  if (!sure)
    return (
      <button className="ghost" type="button" onClick={() => setSure(true)}>
        Remove the key
      </button>
    );
  return (
    <>
      <button className="ghost danger" type="button" autoFocus onClick={remove}>
        Remove it
      </button>
      <button className="ghost" type="button" onClick={() => setSure(false)}>
        Keep it
      </button>
    </>
  );
}

/** In the account menu: today so far, and the way to the card. */
export function UseInMenu({ use, onKey }: { use: Use; onKey: () => void }) {
  const { limit, ownKey, spent } = use;
  if (limit === null && !ownKey) return null;
  return (
    <>
      {ownKey || !limit ? null : (
        <div className="use-today">
          <p>
            <span>Free AI today</span>
            <b>
              {dollars(Math.min(spent, limit))} of {dollars(limit)}
            </b>
          </p>
          <Meter value={spent} max={limit} says={`${dollars(spent)} of ${dollars(limit)} used`} />
        </div>
      )}
      <button type="button" onClick={onKey}>
        <svg aria-hidden="true">
          <use href="#i-key" />
        </svg>
        Your Claude key{ownKey ? <small>…{ownKey.ending}</small> : null}
      </button>
    </>
  );
}
