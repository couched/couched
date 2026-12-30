/**
 * Asks Cloudflare Turnstile whether a person is filling in a form, when the site
 * uses it (server/security/person-check.ts). Most people never see anything; now
 * and then it asks for one click, and only then takes up room. Nothing is loaded
 * from Cloudflare until a form that needs it is open.
 */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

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

/** How long Cloudflare may take when it isn't waiting for the person. */
const LONGEST_MS = 20_000;

interface Check {
  /** One token, good for one try. Waits while the person is being asked. */
  token: () => Promise<string>;
  stop: () => void;
}

function startCheck(
  siteKey: string,
  action: string,
  place: HTMLElement,
  onAsking: (asking: boolean) => void,
): Check {
  let turnstile: Turnstile | null = null;
  let id: string | null = null;
  let state: "checking" | "ready" | "used" | "failed" | "stopped" = "checking";
  let token = "";
  let waiting: { resolve: (token: string) => void; reject: (error: Error) => void } | null = null;
  let asking = false;
  let patience: ReturnType<typeof setTimeout> | undefined;
  /** The person may take as long as they like over the box; Cloudflare may not. */
  const beWaited = () => {
    clearTimeout(patience);
    if (waiting && !asking) patience = setTimeout(fail, LONGEST_MS);
  };
  const ask = (now: boolean) => {
    asking = now;
    onAsking(now);
    beWaited();
  };
  const hand = () => {
    if (!waiting || state !== "ready") return;
    state = "used";
    waiting.resolve(token);
    waiting = null;
    beWaited();
  };
  const fail = () => {
    if (state === "stopped") return;
    state = "failed";
    waiting?.reject(blocked());
    waiting = null;
    ask(false);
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
        "before-interactive-callback": () => ask(true),
        "after-interactive-callback": () => ask(false),
      });
    }, fail);
  };
  start();
  return {
    token: () =>
      new Promise((resolve, reject) => {
        waiting = { resolve, reject };
        beWaited();
        if (state === "ready") return hand();
        if (state !== "used" && state !== "failed") return;
        // Each token works once, so a second try needs a new one.
        if (!turnstile || !id) return start();
        state = "checking";
        turnstile.reset(id);
      }),
    stop: () => {
      state = "stopped";
      clearTimeout(patience);
      if (turnstile && id) turnstile.remove(id);
    },
  };
}

/**
 * `place` goes in the form. `token` is what to send along: null when the site
 * doesn't check. `waitingFor` says what sending waits for, while it does.
 */
export function usePersonCheck(
  action: "sign-up" | "contact",
  on = true,
): { place: ReactNode; token: () => Promise<string | null>; waitingFor: string | null } {
  const siteKey = useContext(PersonCheckKey);
  const place = useRef<HTMLDivElement>(null);
  const check = useRef<Check | null>(null);
  /** There is a box to tick. */
  const [asking, setAsking] = useState(false);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!siteKey || !on || !place.current) return;
    const started = startCheck(siteKey, action, place.current, setAsking);
    check.current = started;
    return () => {
      check.current = null;
      started.stop();
      setAsking(false);
    };
  }, [siteKey, on, action]);
  // On a phone the box can be out of sight, under the keyboard.
  useEffect(() => {
    if (asking && waiting) place.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [asking, waiting]);
  const token = useCallback(async () => {
    if (!check.current) return null;
    setWaiting(true);
    try {
      return await check.current.token();
    } finally {
      setWaiting(false);
    }
  }, []);
  return {
    place:
      siteKey && on ? (
        <div className={`person-check${asking ? " asking" : ""}`}>
          <p role="status">
            {asking ? "One more thing: tick this box, so we know you’re a person." : null}
          </p>
          <div ref={place} />
        </div>
      ) : null,
    token,
    waitingFor: !waiting ? null : asking ? "Tick the box first" : "Checking you’re a person…",
  };
}
