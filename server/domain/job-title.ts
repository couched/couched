/** An occupation inside a sentence: "bookkeeper", but "HGV driver", "IT support" and "GP receptionist" keep their capitals. */
export const jobInSentence = (occupation: string): string =>
  /^\S(?=[^a-z]|\S*[A-Z])/.test(occupation)
    ? occupation
    : `${occupation.charAt(0).toLowerCase()}${occupation.slice(1)}`;

/** The job in "High-stress ER nurse working night shifts, on leave since June": what comes before anything about it. */
export const jobIn = (work: string): string =>
  (work.split(/\s*(?:[,;.(]|\b(?:at|in|on|for|who|with|working|and)\b)/i)[0] ?? "").slice(0, 60);

/** Just the job: some occupations go on to say where, or since when. */
export const jobOnly = (occupation: string): string =>
  jobInSentence(occupation.split(/\s*[,;(]\s*/)[0] || occupation);
