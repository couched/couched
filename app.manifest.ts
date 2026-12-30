export default {
  id: "couched",
  displayName: "Couched",
  aliases: [],
  routing: {
    domainSummary:
      "Practising therapy on invented AI patients: sessions, evaluations and single skills",
    canonicalIntents: [
      "create a patient",
      "start a session",
      "evaluate a reply",
      "practise one skill",
    ],
    entityNouns: ["patient", "session", "skill"],
    negativeDisambiguators: ["real clients", "therapy for yourself"],
  },
  screens: {
    defaultLandingScreen: "home",
    definitions: {
      home: { show: { route: "/" } },
      practice: { show: { route: "/practice" } },
    },
  },
};
