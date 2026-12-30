/**
 * A page left open keeps running the code it came with. When the site has a
 * newer one, the page is loaded again by itself: as someone comes back to it,
 * or once it has been left alone for a while, and only when nothing would be
 * lost. Whatever is nowhere but on the screen says so with `data-only-here`.
 */
import { useEffect } from "react";

import { underWay } from "./api";

const ASK_EVERY_MS = 60_000;
const LOOK_EVERY_MS = 5_000;
const LEFT_ALONE_MS = 30_000;
/** The build this tab was last loaded again for: never twice for the same one. */
const DONE = "couched-loaded-for";

interface Built {
  __reactRouterManifest?: { version?: string };
}

export function useNewest(): void {
  useEffect(() => {
    // oxlint-disable-next-line no-underscore-dangle -- React Router's own name for it
    const version = (window as Built).__reactRouterManifest?.version;
    // While developing, the page is loaded again as the code changes.
    if (!import.meta.env.PROD || !version) return;
    return keepNewest(version, () => window.location.reload());
  }, []);
}

export function keepNewest(mine: string, reload: () => void): () => void {
  let newer: string | null = null;
  let askedAt = Date.now();
  let touchedAt = Date.now();
  let cameBackAt = 0;

  async function look(): Promise<void> {
    if (document.hidden) return;
    if (!newer && Date.now() - askedAt >= ASK_EVERY_MS) {
      askedAt = Date.now();
      newer = await newerThan(mine);
    }
    const quiet = cameBackAt > touchedAt || Date.now() - touchedAt >= LEFT_ALONE_MS;
    if (newer && quiet && !document.hidden && nothingToLose() && firstTimeFor(newer)) reload();
  }
  const touched = () => void (touchedAt = Date.now());
  const seen = () => {
    if (document.hidden) return;
    cameBackAt = Date.now();
    askedAt = 0;
    void look();
  };

  const every = setInterval(() => void look(), LOOK_EVERY_MS);
  const touches = ["pointerdown", "pointermove", "keydown", "wheel", "touchmove"];
  for (const kind of touches) document.addEventListener(kind, touched, { passive: true });
  document.addEventListener("visibilitychange", seen);
  return () => {
    clearInterval(every);
    for (const kind of touches) document.removeEventListener(kind, touched);
    document.removeEventListener("visibilitychange", seen);
  };
}

/** The build the site has now, if it isn't this one. No answer is no news. */
async function newerThan(mine: string): Promise<string | null> {
  try {
    const response = await fetch("/version", { cache: "no-store" });
    const version = response.ok ? (await response.text()).trim() : "";
    return /^[\w-]{4,64}$/.test(version) && version !== mine ? version : null;
  } catch {
    return null;
  }
}

/** Nothing typed, open, on its way or being read, and nothing that is only on the screen. */
export function nothingToLose(): boolean {
  if (underWay()) return false;
  const open = "dialog[open], details[open], [aria-modal=true], [aria-expanded=true]";
  if (document.querySelector(`${open}, [data-only-here]`)) return false;
  const boxes = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    "textarea, input:not([type=checkbox], [type=radio], [type=range], [type=color])",
  );
  if ([...boxes].some((box) => box.value.trim())) return false;
  // In the middle of something long: it would open at one of its ends again.
  return [...document.querySelectorAll(".scroll, .coach-notes")].every(
    (el) => el.scrollTop < 40 || el.scrollHeight - el.clientHeight - el.scrollTop < 40,
  );
}

function firstTimeFor(version: string): boolean {
  try {
    if (sessionStorage.getItem(DONE) === version) return false;
    sessionStorage.setItem(DONE, version);
    return true;
  } catch {
    return false; // Where nothing can be remembered, it could go on for ever.
  }
}
