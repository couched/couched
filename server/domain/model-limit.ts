/** Reading an AI provider's error: has what Couched runs on been used up (a subscription's limit, an API account's credit), or is it only busy? */
export type ModelLimit = { kind: "used-up"; until: string | null } | { kind: "busy" };

export function modelLimit(error: string): ModelLimit | null {
  if (
    /(usage|hour|daily|weekly|monthly|session|spend(ing)?) limit|hit your .*limit|credit balance|out of (extra )?(usage|credits)|insufficient_quota|exceeded your current quota/i.test(
      error,
    )
  ) {
    // "resets 4:20pm (UTC)", "resets Dec 24, 3am (Europe/Vilnius)"
    const [, when, zone] =
      /resets (?:at )?([^()\n|]{1,40}?)\s*(?:\(([\w/+-]{1,40})\)|[.|\n]|$)/i.exec(error) ?? [];
    return { kind: "used-up", until: when ? [when, zone].filter(Boolean).join(" ") : null };
  }
  return /rate.?limit|too many requests|overloaded/i.test(error) ? { kind: "busy" } : null;
}
