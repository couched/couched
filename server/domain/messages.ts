/** How many messages the contact form takes in a day, so nobody can fill the place up with them. */
export const MESSAGES_A_DAY = { person: 5, site: 200 };

/** Why a message can't be taken now, or null when it can. */
export function tooMany(today: { fromThem: number; inAll: number }): string | null {
  if (today.fromThem >= MESSAGES_A_DAY.person)
    return "You’ve sent a few messages today already. They’ve arrived. You can write again tomorrow.";
  if (today.inAll >= MESSAGES_A_DAY.site)
    return "A lot of messages have come in today. Try again tomorrow.";
  return null;
}
