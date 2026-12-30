/**
 * What sort of time they had between two sessions. Drawn here and not left to
 * the AI: asked for something "rarely", it makes every week the same middling
 * drama, and every task done for four days and then dropped.
 */
interface Chance {
  share: number;
  is: string;
}

const WEEKS: readonly Chance[] = [
  { share: 0.4, is: "an ordinary one: nothing much happened, one or two small everyday things" },
  { share: 0.2, is: "a slightly better one: something small went well, or was easier than usual" },
  {
    share: 0.33,
    is: "a harder one: something small or middling went wrong, of the sort their life has in it",
  },
  {
    share: 0.07,
    is: "one in which something serious happened that their life was already heading towards (a breakup, a job lost, a relapse, bad news about someone)",
  },
];

/** Only if there was something to do. */
const TASKS: readonly Chance[] = [
  { share: 0.3, is: "they did it" },
  { share: 0.35, is: "they did some of it, or did it their own way" },
  { share: 0.2, is: "it slipped their mind" },
  { share: 0.15, is: "they didn't want to, and left it" },
];

export interface KindOfWeek {
  week: string;
  task: string;
}

export const kindOfWeek = (random: () => number = Math.random): KindOfWeek => ({
  week: drawn(WEEKS, random()),
  task: drawn(TASKS, random()),
});

function drawn(chances: readonly Chance[], at: number): string {
  let left = at;
  for (const { share, is } of chances) {
    left -= share;
    if (left < 0) return is;
  }
  return chances[0]?.is ?? "";
}
