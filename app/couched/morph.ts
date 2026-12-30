import { flushSync } from "react-dom";

/**
 * Change the page so that what's on screen turns into what comes next: the box
 * on the homepage becomes the chat, the light becomes the patient's avatar.
 * What turns into what is set by `view-transition-name` in styles/conversation.css.
 * Browsers without it, and people who prefer less motion, just get the change.
 */
export function morph(update: () => void) {
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return update();
  const transition = document.startViewTransition(() => flushSync(update));
  // Skipped (a hidden tab, a second change straight after): the update still happened.
  for (const step of [transition.ready, transition.finished]) step.catch(() => undefined);
}
