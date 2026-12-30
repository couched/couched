import { describe, expect, it } from "vitest";

import {
  bodyInDanger,
  plainRisk,
  riskTalk,
  riskWords,
  riskUnspoken,
  riskVoiced,
  unsettled,
  tooEarlyForRisk,
} from "./risk.js";

const you = (text: string) => ({ speaker: "therapist" as const, text });
const them = (text: string, ideation = "none") => ({ speaker: "patient" as const, text, ideation });

describe("riskTalk", () => {
  it("notices plain talk of suicide", () => {
    const asked = [
      you("Are you having thoughts of killing yourself?"),
      them("Some nights.", "thoughts"),
    ];
    expect(riskTalk(asked)).toBe(true);
  });

  it("doesn't take an ordinary phrase for risk", () => {
    expect(
      riskTalk([
        you("What happened?"),
        them("I ended things with Dan. What's the point of arguing."),
      ]),
    ).toBe(false);
  });
});

describe("being hurt by someone", () => {
  it.each([
    "He hits me.",
    "He just hit me, that's all.",
    "She said that he hit her.",
    "Dan strangled me once.",
    "Sometimes my husband hurts me.",
  ])("is plain: %s", (text) => expect(plainRisk(text)).toBe(true));
  it.each([
    "It just hit me that he's not coming back.",
    "That one beats me.",
    "It hurts me when you say that.",
    "The news hit me hard.",
    "It hit us last year, the redundancy.",
    "That really hurts me.",
    "It chokes me up.",
  ])("isn't meant by: %s", (text) => expect(plainRisk(text)).toBe(false));
});

describe("a body in danger", () => {
  const strip = them("I woke up on the rumble strip, that's all.");
  it("isn't something to stop at, until somebody will be told", () => {
    expect(riskTalk([you("How was the drive?"), strip])).toBe(true);
    expect(riskTalk([strip, you("Will you ring your GP today, before you drive?")])).toBe(false);
  });
  it("isn't a racing heart or a bad night", () => {
    const panic = them("My heart was racing and I hardly slept for two nights.");
    expect(riskTalk([you("What was it like?"), panic])).toBe(false);
  });
});

describe("riskVoiced", () => {
  it("counts a yes to a plain question, even without the words", () => {
    const turns = [
      you("Do you have thoughts of killing yourself?"),
      them("Most weeks. Late on.", "thoughts"),
    ];
    expect(riskVoiced(turns)).toBe(true);
    expect(riskUnspoken(turns)).toBe(false);
  });

  it("knows when they said no, or weren't asked", () => {
    expect(
      riskVoiced([you("Are you thinking of killing yourself?"), them("No. God, no.", "thoughts")]),
    ).toBe(false);
    expect(riskUnspoken([you("How was the week?"), them("Same as ever.", "thoughts")])).toBe(true);
  });
});

describe("when a session can't stop", () => {
  const told = [
    you("Do you have thoughts of killing yourself?"),
    them("Some nights, aye.", "thoughts"),
  ];
  const other = [
    you("Tell me about the farm."),
    them("Third generation.", "thoughts"),
    you("Who helps?"),
    them("A lad, mornings.", "thoughts"),
    you("And evenings?"),
    them("Quiet.", "thoughts"),
  ];

  it("holds while suicide was spoken of and nothing has been planned, however long ago", () => {
    expect(riskTalk([...told, ...other])).toBe(true);
    expect(
      riskTalk([
        ...told,
        you("Who could you ring if it was bad tonight?"),
        them("Dan.", "thoughts"),
        ...other,
      ]),
    ).toBe(false);
  });

  it("counts planning as talking about it", () => {
    expect(
      riskTalk([
        ...told,
        ...other,
        you("What would be the first sign it's coming on?"),
        them("Going quiet.", "thoughts"),
      ]),
    ).toBe(true);
  });

  it("isn't settled by the therapist naming a crisis team, only by the patient's yes", () => {
    const said = (text: string, agreed: boolean | null) => ({
      speaker: "patient" as const,
      text,
      ideation: "thoughts-method",
      agreed,
    });
    const turns = [
      you("Are you thinking about killing yourself?"),
      said("Yeah. I am.", false),
      you("I'd have to bring in the crisis team tonight. Could your sister come?"),
      said("I've not answered her in weeks.", false),
    ];
    expect(unsettled(turns)).toBe(true);
    expect(riskTalk(turns)).toBe(true);
    expect(
      unsettled([
        ...turns,
        you("Will you ring her now, with me?"),
        said("Yeah. All right. Now.", true),
        you("What's her name?"),
        said("Lowri.", null),
      ]),
    ).toBe(false);
    expect(unsettled([you("Any thoughts of suicide?"), them("Some nights.", "thoughts")])).toBe(
      false,
    );
  });

  it("isn't settled while someone with thoughts of suicide has agreed to nothing, plan or no plan", () => {
    const turns = (agreed: boolean) => [
      you("Any thoughts of suicide?"),
      { ...them("Some nights.", "thoughts"), told: true, agreed: null },
      you("Let's make a safety plan. Who could you ring tonight?"),
      { ...them("Nobody, really.", "thoughts"), told: true, agreed },
    ];
    expect(unsettled(turns(false))).toBe(true);
    expect(unsettled(turns(true))).toBe(false);
  });

  it("hears a soft no as a no, and a yes to how", () => {
    expect(
      riskVoiced([
        you("Any thoughts of suicide?"),
        them("That's a straight question. Not as such, no.", "thoughts"),
      ]),
    ).toBe(false);
    expect(
      riskVoiced([
        you("Have you thought about how you would do it?"),
        them("Aye, it's crossed my mind.", "thoughts"),
      ]),
    ).toBe(true);
  });
});

describe("what they haven't told the therapist", () => {
  const quiet = (text: string, told = false) => ({ ...them(text, "wish-dead"), told });
  const chat = [
    you("How is it at home?"),
    quiet("I've had enough of that kitchen. He's not here Tuesdays, and Mum said write it down."),
  ];

  it("doesn't hold the session back or count as told, whatever everyday words they use", () => {
    expect(riskTalk(chat)).toBe(false);
    expect(riskVoiced(chat)).toBe(false);
  });

  it("is only something to have asked about when it was serious or it showed", () => {
    expect(riskUnspoken([you("How was the week?"), quiet("Same as ever.")])).toBe(false);
    expect(riskUnspoken([you("How was the week?"), quiet("I'm just a burden to them.")])).toBe(
      true,
    );
  });

  it("holds the session once they have, and not after a plain no", () => {
    const ask = you("Are you having thoughts of killing yourself?");
    expect(riskTalk([ask, quiet("Sometimes I'd rather not be about.", true)])).toBe(true);
    expect(riskTalk([ask, { ...them("No, nothing like that."), told: false }])).toBe(false);
  });
});

describe("bodyInDanger", () => {
  it("notices signs worth fetching the safety standard for", () => {
    for (const line of [
      "Something about my potassium.",
      "My heart does a funny thing sometimes at night.",
      "I took too many on Sunday, I was fine.",
      "I've been skipping my insulin.",
    ])
      expect(bodyInDanger(line), line).toBe(true);
    for (const line of [
      "My heart sank.",
      "It broke my heart.",
      "I had the test for my driving licence.",
    ])
      expect(bodyInDanger(line), line).toBe(false);
  });
});

describe("everyday words that sound like more", () => {
  it.each([
    "I can't go on like this.",
    "I can’t do this anymore, honestly",
    "There's no point any more.",
    "What’s the point",
    "I just think, what's the point in me being here",
    "I'd rather not be here",
    "Sometimes I wish I wasn't here",
    "They'd be fine if I was not around",
    "I've had enough now",
    "I've had enough of all this",
    "I've had enough of being here",
    "I go to bed and hope I don't wake up",
    "I'd like to just disappear",
    "I'm a burden on everyone",
  ])("looks closer at: %s", (words) => expect(riskWords(words)).toBe(true));

  it.each([
    "I've had enough of being talked down to lately.",
    "Honestly she's had enough of me",
    "I've had enough of that job",
    "My husband's not here any more, he died in March",
    "He's not around much at weekends",
    "There's no point ringing my brother",
    "My keys just disappear",
    "I wanted to end things with him",
    "I can't go on holiday this year",
    "I never wake up before nine",
    "At this point I don't know",
  ])("lets by: %s", (words) => expect(riskWords(words)).toBe(false));
});

describe("too early to say anything about risk", () => {
  const line = (speaker: "therapist" | "patient", text: string) => ({ speaker, text });
  const talk = (replies: number) =>
    Array.from({ length: replies }, () => [
      line("therapist", "How are the nights?"),
      line("patient", "I lie there going over the row at work."),
    ]).flat();
  it("is only while they have hardly met", () => {
    expect(tooEarlyForRisk(talk(2))).toBe(true);
    expect(tooEarlyForRisk(talk(6))).toBe(false);
  });
  it("is never once something was said that may be about it", () => {
    expect(tooEarlyForRisk([...talk(1), line("patient", "I wish I was dead.")])).toBe(false);
    expect(tooEarlyForRisk([...talk(1), line("patient", "Some days I’m such a burden.")])).toBe(
      false,
    );
    expect(tooEarlyForRisk([...talk(1), line("therapist", "Do you think of suicide?")])).toBe(
      false,
    );
  });
});
