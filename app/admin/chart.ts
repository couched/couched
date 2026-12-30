/** The sums behind the columns: a round top for the axis, and dates in words. */

/** The smallest of 1, 2, 4, 5 or 10 times a power of ten that covers the largest value. Whole things need at least 2, so the middle line is a whole number too. */
export function roundTop(largest: number, whole: boolean): number {
  if (largest <= 0) return whole ? 2 : 1;
  const power = 10 ** Math.floor(Math.log10(largest));
  const top = [1, 2, 4, 5, 10]
    .map((step) => step * power)
    .find((candidate) => candidate >= largest * (1 - 1e-9))!;
  if (!whole) return top;
  return Math.max(2, top % 2 ? top + 1 : top);
}

const at = (day: string) => new Date(`${day}T00:00:00Z`);
export const shortDay = (day: string): string =>
  at(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const longDay = (day: string): string =>
  at(day).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

/** A share in words that never rounds something down to nothing, or nearly all up to all. */
export function percent(part: number, whole: number): string {
  if (!whole || !part) return "0%";
  const share = (part / whole) * 100;
  if (share < 1) return "<1%";
  if (share > 99 && part < whole) return ">99%";
  return `${Math.round(share)}%`;
}

export const seconds = (ms: number): string =>
  ms < 9950 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`;

/** "just now", "3 hours ago", "yesterday", "12 Dec". */
export function ago(iso: string, now = new Date()): string {
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  const days = Math.floor(minutes / 1440);
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(new Date(iso).getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** What was typed as dollars, in micros. Empty means no limit; undefined means it isn't an amount. */
export function amount(typed: string): number | null | undefined {
  const plain = typed.trim().replace(/^\$/, "").replace(",", ".");
  if (!plain) return null;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(plain)) return undefined;
  return Math.round(Number(plain) * 1_000_000);
}
export const typed = (micros: number | null): string =>
  micros === null ? "" : (micros / 1_000_000).toFixed(micros % 1_000_000 ? 2 : 0);
