/** The therapist ends the session long before the hour is up. The patient is told how long they had, and the room says so too. */

/** Up to here an ending is early; after it, it is only a little short. */
const EARLY = 35;

export const isCutShort = (minutes: number): boolean => minutes < EARLY;

export const sentAway = (minutes: number, name: string): string =>
  `You end the session about ${minutes > 1 ? `${minutes} minutes` : "a minute"} in. ${name} looks at you.`;

/** How it is for someone who came for the hour. A fact, not how to feel about it. */
export const hadExpected = (minutes: number): string => {
  if (minutes <= 10) return "had only just sat down, and thought there was most of an hour to come";
  return `thought there was ${minutes < 25 ? "another half an hour" : "a good while"} to come`;
};
