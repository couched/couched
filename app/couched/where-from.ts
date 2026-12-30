/** The site whose link brought them here: its name only, never the page they were on. A utm_source in the address wins. */
export function whereFrom(search: string, referrer: string, here: string): string | null {
  const named = new URLSearchParams(search)
    .get("utm_source")
    ?.trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  if (named && /^[a-z0-9][a-z0-9._-]{0,79}$/.test(named)) return named;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    return host && host !== here.replace(/^www\./, "") ? host : null;
  } catch {
    return null;
  }
}
