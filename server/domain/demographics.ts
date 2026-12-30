/** Who a random patient is, picked by code so that they vary. The lists are the first version's. */
export interface Demographics {
  age: number;
  ethnicity: string;
  occupation: string;
}

const ETHNICITIES = [
  "American (Caucasian)",
  "British (English)",
  "Irish",
  "Scottish",
  "German-American",
  "Italian-American",
  "Jewish-American",
  "African-American",
  "Hispanic/Latino",
  "Mexican-American",
  "Chinese-American",
  "Japanese",
  "Korean",
  "Indian",
  "Pakistani",
  "Nigerian",
  "Egyptian",
  "Russian",
  "Polish",
  "French",
  "Australian",
  "Canadian",
];

const OCCUPATIONS = [
  "Teacher",
  "Nurse",
  "Software Engineer",
  "Marketing Manager",
  "Accountant",
  "Sales Representative",
  "Construction Worker",
  "Restaurant Server",
  "Mechanic",
  "Social Worker",
  "Police Officer",
  "Firefighter",
  "Graphic Designer",
  "Writer",
  "Retail Manager",
  "Bank Teller",
  "Electrician",
  "Real Estate Agent",
  "Chef",
  "Veterinarian",
  "Physical Therapist",
  "Insurance Agent",
  "Truck Driver",
  "Administrative Assistant",
  "Librarian",
  "Pharmacist",
  "Dental Hygienist",
];

const YOUNGEST = 22;
const OLDEST = 65;

export function sampleDemographics(random: () => number = Math.random): Demographics {
  const one = (list: string[]) => list[Math.floor(random() * list.length)]!;
  return {
    age: YOUNGEST + Math.floor(random() * (OLDEST - YOUNGEST + 1)),
    ethnicity: one(ETHNICITIES),
    occupation: one(OCCUPATIONS),
  };
}

const SAYS: [words: RegExp, pronouns: string][] = [
  [/\b(non-?binary|they\/them)\b/i, "they/them"],
  [/\b(woman|female|girl|she|lady)\b/i, "she/her"],
  [/\b(man|male|boy|he|guy)\b/i, "he/him"],
];

const DECADE = /\b(?:(early|mid|late)[ -])?([2-9])0s\b/i;
const INTO = { early: 2, mid: 5, late: 8 };

function ageIn(text: string): number | undefined {
  const exact = Number(/\b(\d{2,3})\b/.exec(text)?.[1]);
  if (exact >= 13 && exact <= 100) return exact;
  const [, part = "mid", tens] = DECADE.exec(text) ?? [];
  return tens ? Number(tens) * 10 + INTO[part.toLowerCase() as keyof typeof INTO] : undefined;
}

/** The age and pronouns in "45-year-old Irish woman", as far as it gives them. */
export function readDemographics(text: string): { age?: number; pronouns?: string } {
  const age = ageIn(text);
  const pronouns = SAYS.find(([words]) => words.test(text))?.[1];
  return {
    ...(age ? { age } : {}),
    ...(pronouns ? { pronouns } : {}),
  };
}
