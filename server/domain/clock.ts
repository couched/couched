/**
 * The session clock. Real time doesn't pass in a typed session, so each of the
 * therapist's replies stands for a few minutes of a 50-minute hour: about
 * thirteen replies. Notes from the room say when time is running out, so the
 * therapist can pace the ending; there is no clock on screen.
 *
 * Nobody is sent home in the middle of talking about suicide because the hour
 * is up: while risk is being talked about, a session may run over, up to a limit.
 * While they think of suicide and nothing is agreed for tonight there is no
 * limit: only the therapist can end it.
 *
 * Nor is there one once they choose to keep talking when time is up.
 */
export const SESSION_MINUTES = 50;
export const MINUTES_PER_REPLY = 4;
/** How far a session may run over while risk is being talked about: six more replies. */
export const OVERRUN_MINUTES = 24;

export type ClockEvent = "fifteen-left" | "five-left" | "running-over" | "time-up" | null;

/** Minutes at which a note tells the therapist how long is left. */
const MARKS: [minute: number, event: "fifteen-left" | "five-left"][] = [
  [35, "fifteen-left"],
  [45, "five-left"],
];

/** What the room says when the clock crosses a mark. */
export const CLOCK_NOTES: Record<Exclude<ClockEvent, null>, string> = {
  "fifteen-left":
    "About fifteen minutes left, around four more replies. When time's up, you can keep talking if you like.",
  "five-left":
    "About five minutes left. Start bringing it to a close, or keep talking once time is up.",
  "running-over": "That's time, but this can't be left here. You can run over.",
  "time-up": "That's time. Say goodbye, or keep talking.",
};
/** Said when they carry on. */
export const KEPT_TALKING = "You keep talking. It ends when you say goodbye or end the session.";

export interface ClockReading {
  minutes: number;
  /** What this reply crossed, if anything. */
  event: ClockEvent;
}

/** Advance the clock by one therapist reply. */
export function tick(
  minutesBefore: number,
  options: { riskTalk?: boolean; unsettled?: boolean; noLimit?: boolean } = {},
): ClockReading {
  const minutes = Math.min(SESSION_MINUTES + OVERRUN_MINUTES, minutesBefore + MINUTES_PER_REPLY);
  if (options.noLimit) return { minutes, event: null };
  if (minutes >= SESSION_MINUTES) {
    if (!options.unsettled && (!options.riskTalk || minutes >= SESSION_MINUTES + OVERRUN_MINUTES)) {
      return {
        minutes: minutesBefore < SESSION_MINUTES ? SESSION_MINUTES : minutes,
        event: "time-up",
      };
    }
    return {
      minutes: minutesBefore < SESSION_MINUTES ? SESSION_MINUTES : minutes,
      event: minutesBefore < SESSION_MINUTES ? "running-over" : null,
    };
  }
  const crossed = MARKS.find(([mark]) => minutesBefore < mark && minutes >= mark);
  return { minutes, event: crossed ? crossed[1] : null };
}

/** "0:12" style label, for transcripts read outside the room. */
export function formatClock(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours}:${String(rest).padStart(2, "0")}`;
}

/** Roughly how many replies a session holds, for the Coach to say. */
export const REPLIES_PER_SESSION = Math.ceil(SESSION_MINUTES / MINUTES_PER_REPLY);
