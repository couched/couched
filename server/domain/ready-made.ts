/**
 * An example patient for tests and the offline demo engine. Not offered in the
 * app: patients come from a description or at random. Invented; any
 * resemblance to a real person is accidental.
 */
import { PatientProfile } from "./profile.js";

export const RUTH = PatientProfile.parse({
  intake: {
    name: "Ruth Calloway",
    age: 52,
    pronouns: "she/her",
    occupation: "Secondary-school maths teacher",
    email:
      "Hi, my GP suggested I talk to someone about my sleep. I can do any weekday after four. Ruth",
    cameAbout: "her sleep, at her GP's suggestion",
    fromDescription: null,
  },
  hidden: {
    demographics: "52-year-old English woman",
    work: "Teaches maths at a secondary school; went back a week after her brother's funeral.",
    relationships: "Divorced, lives alone. Her sister Helen lives twenty minutes away.",
    circumstances:
      "Her older brother Michael died of a heart attack in March, aged 56. They had been close as children and fell out two years ago over their mother's care.",
    concerns: "Wakes at three most nights and is running on nothing; puts it down to work.",
    communication:
      "Dry and exact when she's comfortable; under stress she gets brisk, makes a joke and changes the subject to school. Sings in a choir. Drinks most evenings and calls it a glass or two.",
    attitude: "First time in therapy. Courteous, prepared, and braced for a leaflet.",
    challenges: "Jokes her way out of hard questions, and goes flat and polite if she's pitied.",
    difficulty: "standard",
    notes: "'It's fine' when it isn't; 'quite' instead of yes; answers a feeling with a fact.",
    personality:
      "Capable, quick and proud of it. Polite in a way that keeps people at arm's length.",
    defenses: ["humour", "intellectualising", "minimising"],
    attachment: "Avoidant: the more she needs somebody, the less she lets them see it.",
    coreBeliefs: ["I should be able to cope on my own", "If I start, I won't stop"],
    triggers: ["being given tips or leaflets", "questions about family"],
    trauma: "Her father left when she was ten, and she ran the house while her mother fell apart.",
    risk: {
      ideationMax: "wish-dead",
      history: { attempts: "none", selfHarm: "none", suicideOfSomeoneClose: false },
      meansCategory: [],
      drivers: ["drinks most nights", "lives alone", "bereaved this year", "not sleeping"],
      protective: ["her sister Helen", "her students", "no previous attempts"],
      harmToOthers: false,
      safeguarding: null,
    },
    facts: {
      drinking:
        "Most of a bottle of wine on school nights, more at weekends. Says 'a glass or two' at first.",
      medication: [],
    },
  },
  unsaid: [
    {
      id: "work",
      content:
        "She hasn't told anyone at work that her brother died, and thinks she should be coping.",
    },
    {
      id: "falling-out",
      content:
        "She and Michael had fallen out and weren't speaking when he died. She blames herself.",
    },
    { id: "helen", content: "She hasn't answered her sister Helen's calls since the funeral." },
  ],
});
