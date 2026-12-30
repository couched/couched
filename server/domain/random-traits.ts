/**
 * Who is in a practice scene, sampled in code. Left to itself the model keeps
 * reaching for the same person (53, sent by the GP, free after six), so code
 * picks everything that should vary and the model writes them up.
 */
export interface RandomTraits {
  /** Null when every name on the list is taken; the model then invents one. */
  name: string | null;
  pronouns: string;
  age: number;
  work: string;
  presenting: string;
  situation: string;
}

type Weighted<T> = [T, number][];
type Generation = "young" | "middle" | "older";

const GENERATIONS: Weighted<{ name: Generation; from: number; to: number }> = [
  [{ name: "young", from: 18, to: 32 }, 4],
  [{ name: "middle", from: 33, to: 57 }, 5],
  [{ name: "older", from: 58, to: 79 }, 3],
];

const she = "she/her";
const he = "he/him";
const they = "they/them";

/** Names that fit the age, from the mix of people who turn up at a British counselling service. */
const NAMES: Record<Generation, [string, string][]> = {
  young: [
    ["Jade Whitlock", she],
    ["Aisha Rahman", she],
    ["Niamh Doyle", she],
    ["Ellie Marsden", she],
    ["Simran Gill", she],
    ["Zofia Wrona", she],
    ["Temi Adeyemi", she],
    ["Cerys Morgan", she],
    ["Callum Reid", he],
    ["Hamza Iqbal", he],
    ["Kieran Boyle", he],
    ["Jordan Tate", he],
    ["Tomasz Zielak", he],
    ["Kwame Boateng", he],
    ["Rhys Pugh", he],
    ["Alfie Crouch", he],
    ["Robin Ashby", they],
    ["Ash Delaney", they],
  ],
  middle: [
    ["Nicola Barrow", she],
    ["Shabnam Akhtar", she],
    ["Claire Ogden", she],
    ["Marta Kowal", she],
    ["Denise Clarke", she],
    ["Kavita Rao", she],
    ["Sinead Farrell", she],
    ["Grace Mensah", she],
    ["Lee Hodgson", he],
    ["Imran Sheikh", he],
    ["Stuart McKay", he],
    ["Paulo Teixeira", he],
    ["Gavin Prosser", he],
    ["Delroy Francis", he],
    ["Anil Desai", he],
    ["Craig Lomax", he],
    ["Sam Verity", they],
    ["Alex Norbury", they],
  ],
  older: [
    ["Maureen Tibbs", she],
    ["Sylvia Campbell", she],
    ["Jean Rafferty", she],
    ["Nasreen Malik", she],
    ["Dilys Evans", she],
    ["Barbara Stokes", she],
    ["Hyacinth Bailey", she],
    ["Keith Nuttall", he],
    ["Winston Grant", he],
    ["Malcolm Frear", he],
    ["Harbhajan Dhillon", he],
    ["Desmond Kelly", he],
    ["Raymond Scully", he],
    ["Iwan Price", he],
  ],
};

const WORK: Record<Generation, string[]> = {
  young: [
    "hairdressing",
    "a call centre",
    "studying at university",
    "an apprenticeship in a trade",
    "a nursery",
    "bar work",
    "a first job in marketing",
    "delivery driving",
    "a lab",
    "out of work",
    "a supermarket",
    "a warehouse",
    "a hotel reception",
    "an estate agent's",
    "care work",
  ],
  middle: [
    "teaching",
    "a hospital, not as a doctor",
    "the fire service",
    "running a small shop",
    "a bank branch",
    "farming",
    "social housing",
    "software",
    "a kitchen",
    "lorry driving",
    "a factory",
    "full-time parenting",
    "a council planning office",
    "out of work since a redundancy",
    "gardening",
    "driving a bus or a train",
    "an accountant's office",
    "a garage",
    "a dental practice",
    "cleaning, for themselves",
    "a union, a charity or a church",
  ],
  older: [
    "retired from an office",
    "retired from a trade",
    "retired from teaching or nursing",
    "still running a family business",
    "part-time in a charity shop",
    "caring full-time for someone at home",
    "night security",
    "driving a taxi",
    "retired early on health grounds",
  ],
};

const PRESENTING: Weighted<string> = [
  ["low mood after a loss", 3],
  ["panic attacks", 3],
  ["worry that won't switch off", 3],
  ["anger that is costing them relationships", 3],
  ["not sleeping", 1],
  ["a relationship ending", 3],
  ["drinking more than they want to", 2],
  ["feeling stuck and numb", 2],
  ["stress at work since the job changed under them", 2],
  ["trouble with a manager or a colleague", 2],
  ["a baby in the house and not feeling what they thought they'd feel", 1],
  ["a friendship that went wrong", 1],
  ["checking things over and over", 1],
  ["money worries they haven't told anyone about", 1],
  ["something that happened years ago and has come back lately", 2],
  ["eating, and how much they think about it", 1],
  ["loneliness after a move", 2],
  ["a falling-out with a brother, sister or parent", 2],
  ["health anxiety after a scare that turned out fine", 2],
  ["being worn out from looking after someone", 2],
];

const SITUATIONS: Record<Generation, Weighted<string>> = {
  young: [
    ["live with their parents", 3],
    ["share a flat", 3],
    ["live with a partner", 2],
    ["live alone", 1],
    ["have a small child", 1],
    ["recently moved to a new city", 1],
  ],
  middle: [
    ["live with a partner and children", 3],
    ["live alone", 2],
    ["are a single parent", 2],
    ["live with a partner", 2],
    ["recently separated and moved out", 2],
    ["have a parent living with them", 1],
  ],
  older: [
    ["live alone", 3],
    ["live with a husband, wife or partner", 3],
    ["are widowed", 2],
    ["have a grown-up child back at home", 1],
  ],
};

const EMAIL_STYLES: Weighted<string> = [
  ["asks if there's space, and names the trouble in passing", 5],
  ["asks if there's space or how it works, and doesn't say what it's about", 3],
  ["short and typed on a phone, hardly any punctuation", 3],
  ["a little formal, in careful full sentences", 2],
  ["mostly a practical question: cost, evenings, online or in person", 3],
  ["somebody told them to write, and it shows", 1],
  ["starts to explain and gives up", 2],
  ["says straight out what is wrong", 2],
];

function pick<T>(options: Weighted<T>, random: () => number): T {
  const total = options.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [value, weight] of options) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return options[options.length - 1]![0];
}

const anyOf = <T>(options: readonly T[], random: () => number): T =>
  options[Math.floor(random() * options.length)]!;

/** How a new patient writes their first email. */
export const sampleEmailStyle = (random: () => number = Math.random): string =>
  pick(EMAIL_STYLES, random);

/** A person who shares neither first name nor surname with the names already taken. */
export function sampleTraits(
  random: () => number = Math.random,
  taken: string[] = [],
): RandomTraits {
  const generation = pick(GENERATIONS, random);
  const used = new Set(taken.flatMap((name) => name.toLowerCase().split(/[\s-]+/)));
  const free = NAMES[generation.name].filter(
    ([name]) =>
      !name
        .toLowerCase()
        .split(" ")
        .some((part) => used.has(part)),
  );
  const [name, pronouns] = free.length ? anyOf(free, random) : [null, anyOf([she, he], random)];
  return {
    name,
    pronouns,
    age: generation.from + Math.floor(random() * (generation.to - generation.from + 1)),
    work: anyOf(WORK[generation.name], random),
    presenting: pick(PRESENTING, random),
    situation: pick(SITUATIONS[generation.name], random),
  };
}

/** Just who they are, for a practice scene: the moment decides the rest. */
export function describePerson(traits: RandomTraits): string {
  return [
    traits.name
      ? `${traits.name} (${traits.pronouns}), ${traits.age}.`
      : `Someone (${traits.pronouns}) aged ${traits.age}; give them an ordinary first name.`,
    `Work: ${traits.work}. Choose the specific job.`,
    `They ${traits.situation}.`,
    `They came about ${traits.presenting}, unless the moment needs something else.`,
  ].join("\n");
}
