/**
 * The film on the homepage: what is in it, and where each part starts. It's
 * played from the `gh-pages` branch of Couched's repository: copies of the code
 * stay small, and it doesn't pass through Cloudflare, whose free plan is not for video.
 */
export const FROM = "https://couched.github.io";

export interface Film {
  src: string;
  poster: string;
  /** How wide it is for its height. */
  shape: number;
  seconds: number;
  parts: readonly { at: number; title: string }[];
}

const LENGTHS = { wide: 97.7, tall: 85.2 };

export const FILMS: Record<"wide" | "tall", Film> = {
  wide: {
    src: `${FROM}/couched/film/wide.mp4`,
    poster: "/film/wide.jpg",
    shape: 16 / 9,
    seconds: LENGTHS.wide,
    parts: [
      { at: 0, title: "Describe a patient" },
      { at: 8, title: "They get in touch" },
      { at: 11.5, title: "Hold a session" },
      { at: 30.5, title: "Ask the Coach" },
      { at: 37.4, title: "Where the answer comes from" },
      { at: 40.4, title: "Change the patient" },
      { at: 57.8, title: "Check a reply" },
      { at: 67, title: "Say goodbye" },
      { at: 76.9, title: "Get feedback" },
      { at: 88.6, title: "Practise what you missed" },
    ],
  },
  tall: {
    src: `${FROM}/couched/film/tall.mp4`,
    poster: "/film/tall.jpg",
    shape: 9 / 16,
    seconds: LENGTHS.tall,
    parts: [
      { at: 0, title: "Describe a patient" },
      { at: 8.3, title: "They get in touch" },
      { at: 13.4, title: "Hold a session" },
      { at: 35.4, title: "Ask the Coach" },
      { at: 46.5, title: "Where the answer comes from" },
      { at: 50.8, title: "Change the patient" },
      { at: 71.7, title: "See how you did" },
    ],
  },
};

/** 97.7 is 1:38. */
export function clock(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Each part of the film: how long it is, and how much of it has been seen, from 0 to 1. */
export function seenOf(film: Film, now: number): { title: string; long: number; seen: number }[] {
  return film.parts.map(({ at, title }, i) => {
    const long = (film.parts[i + 1]?.at ?? film.seconds) - at;
    return { title, long, seen: Math.min(1, Math.max(0, (now - at) / long)) };
  });
}

/** Where to go for the part before or after. Back goes to the start of this one first, unless it only just began. */
export function jump(film: Film, now: number, way: "back" | "on"): number {
  if (way === "on") return film.parts.find(({ at }) => at > now + 0.05)?.at ?? now;
  return film.parts.findLast(({ at }) => at < now - 1.5)?.at ?? 0;
}
