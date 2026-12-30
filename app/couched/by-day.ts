/** When something was last used, as briefly as it can be said: "Today", "Yesterday", "18 Dec". Days are the reader's own, from midnight. */
export function dayOf(at: string, now = new Date()): string {
  const then = new Date(at);
  if (then >= new Date(now.getFullYear(), now.getMonth(), now.getDate())) return "Today";
  if (then >= new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)) return "Yesterday";
  return then.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(then.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}
