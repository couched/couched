import { type FormEvent, useEffect, useRef, useState } from "react";

import { logIn, problem, signUp } from "./api";
import { usePersonCheck } from "./person-check";

/**
 * The server's rule, set in patches/@agent-native__core.patch. e2e/couched.spec.ts
 * checks that the two are the same.
 */
const SHORTEST_PASSWORD = 8;

/** Email and password. The password never leaves its field except to the server. */
export function AuthForm({
  kind,
  onAuthed,
  onSwitch,
}: {
  kind: "up" | "in";
  onAuthed: (email: string) => void;
  onSwitch: (k: "up" | "in") => void;
}) {
  const up = kind === "up";
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [show, setShow] = useState(false);
  const person = usePersonCheck("sign-up", up);
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  useEffect(() => email.current?.focus({ preventScroll: true }), [kind]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const address = email.current?.value.trim() ?? "";
    const secret = password.current?.value ?? "";
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(address))
      return setError("That doesn't look like an email address.");
    if (up && secret.length < SHORTEST_PASSWORD)
      return setError(`Use at least ${SHORTEST_PASSWORD} characters for your password.`);
    if (!up && !secret) return setError("Type your password.");
    setSending(true);
    try {
      const token = await person.token();
      if (password.current) password.current.value = "";
      await (up ? signUp(address, secret, token) : logIn(address, secret));
      onAuthed(address);
    } catch (err) {
      setSending(false);
      setError(problem(err));
    }
  }

  return (
    <div className="auth-card">
      <form
        className="auth-form"
        aria-label={up ? "Create your account" : "Log in"}
        noValidate
        onSubmit={(event) => void submit(event)}
      >
        <label className="field">
          <span>Email</span>
          <input
            id="d-email"
            ref={email}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            disabled={sending}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <span className="pw">
            <input
              id="d-pw"
              ref={password}
              type={show ? "text" : "password"}
              autoComplete={up ? "new-password" : "current-password"}
              placeholder={up ? `${SHORTEST_PASSWORD} characters or more` : "Your password"}
              required
              disabled={sending}
            />
            <button
              className="pw-eye"
              type="button"
              aria-pressed={show}
              onClick={() => setShow((s) => !s)}
            >
              {show ? "Hide" : "Show"}
            </button>
          </span>
        </label>
        <p className="field-error" role="alert" hidden={!error}>
          {error}
        </p>
        {person.place}
        <button className="btn" type="submit" disabled={sending}>
          {sending
            ? (person.waitingFor ?? (up ? "Creating…" : "Logging in…"))
            : up
              ? "Create account"
              : "Log in"}
        </button>
      </form>
      <p className="fine">
        {up ? (
          <>
            Already have an account?{" "}
            <button className="link" type="button" onClick={() => onSwitch("in")}>
              Log in
            </button>
          </>
        ) : (
          <>
            New here?{" "}
            <button className="link" type="button" onClick={() => onSwitch("up")}>
              Create an account
            </button>
          </>
        )}
      </p>
      {up ? (
        <p className="fine">
          <a className="link" href="/privacy" target="_blank">
            Privacy
          </a>
        </p>
      ) : null}
    </div>
  );
}
