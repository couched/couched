/**
 * Asks Cloudflare Turnstile whether a person is filling in a form, when the site
 * uses it (server/security/person-check.ts). Most people never see anything; now
 * and then it asks for one click, and only then takes up room. Nothing is loaded
 * from Cloudflare until a form that needs it is open.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef } from "react";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface Turnstile {
  render(place: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Turnstile's public key, or null when the site doesn't check. */
export const PersonCheckKey = createContext<string | null>(null);

let loading: Promise<Turnstile> | null = null;
const load = (): Promise<Turnstile> =>
  (loading ??= new Promise<Turnstile>((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement("script");
    const failed = () => {
      loading = null;
      script.remove();
      reject(new Error("Turnstile didn’t load"));
    };
    script.src = SCRIPT;
    script.async = true;
    script.addEventListener("load", () =>
      window.turnstile ? resolve(window.turnstile) : failed(),
    );
    script.addEventListener("error", failed);
    document.head.append(script);
  }));

const blocked = () =>
  new Error(
    "We couldn’t check that you’re a person. If something in your browser blocks Cloudflare, allow it here, then reload the page.",
  );

interface Check {
  /** One token, good for one try. Waits while the person is being asked. */
  token: () => Promise<string>;
  stop: () => void;
}

function startCheck(siteKey: string, action: string, place: HTMLElement): Check {
  let turnstile: Turnstile | null = null;
  let id: string | null = null;
  let state: "checking" | "ready" | "used" | "failed" | "stopped" = "checking";
  let token = "";
  let waiting: { resolve: (token: string) => void; reject: (error: Error) => void } | null = null;
  const hand = () => {
    if (!waiting || state !== "ready") return;
    state = "used";
    waiting.resolve(token);
    waiting = null;
  };
  const fail = () => {
    if (state === "stopped") return;
    state = "failed";
    waiting?.reject(blocked());
    waiting = null;
  };
  const start = () => {
    state = "checking";
    load().then((loaded) => {
      if (state === "stopped") return;
      turnstile = loaded;
      id = loaded.render(place, {
        sitekey: siteKey,
        action,
        theme: "dark",
        size: "flexible",
        appearance: "interaction-only",
        callback: (given: string) => {
          token = given;
          state = "ready";
          hand();
        },
        "expired-callback": () => {
          if (state === "ready") state = "checking";
        },
        "error-callback": fail,
        "unsupported-callback": fail,
        "before-interactive-callback": () => place.classList.add("asking"),
        "after-interactive-callback": () => place.classList.remove("asking"),
      });
    }, fail);
  };
  start();
  return {
    token: () =>
      new Promise((resolve, reject) => {
        waiting = { resolve, reject };
        if (state === "ready") return hand();
        if (state !== "used" && state !== "failed") return;
        // Each token works once, so a second try needs a new one.
        if (!turnstile || !id) return start();
        state = "checking";
        turnstile.reset(id);
      }),
    stop: () => {
      state = "stopped";
      if (turnstile && id) turnstile.remove(id);
    },
  };
}

/** `place` goes in the form. `token` is what to send along: null when the site doesn't check. */
export function usePersonCheck(
  action: "sign-up" | "contact",
  on = true,
): { place: ReactNode; token: () => Promise<string | null> } {
  const siteKey = useContext(PersonCheckKey);
  const place = useRef<HTMLDivElement>(null);
  const check = useRef<Check | null>(null);
  useEffect(() => {
    if (!siteKey || !on || !place.current) return;
    const started = startCheck(siteKey, action, place.current);
    check.current = started;
    return () => {
      check.current = null;
      started.stop();
    };
  }, [siteKey, on, action]);
  const token = useCallback(async () => (check.current ? check.current.token() : null), []);
  return { place: siteKey && on ? <div className="person-check" ref={place} /> : null, token };
}
