/**
 * The public page of each skill: what someone looks for when they don't know
 * how to do it yet, answered with one moment and what could be said in it.
 * The lines are examples written for Couched, after what a good reply does
 * (server/domain/skills.ts) and the guides in knowledge/. Every skill has one.
 */
import type { SkillId } from "../../server/domain/skills";

export interface SkillPage {
  /** /skills/<slug>. Never change one that is public: links to it would break. */
  slug: string;
  /** As people would search for it. */
  title: string;
  /** Under the title in search results: 155 characters at most. */
  description: string;
  /** The short answer. */
  lead: string;
  moment: string;
  client: string;
  /** What is easily said, and what it does. */
  closes: { say: string; why: string };
  opens: { say: string; why: string }[];
  remember: string[];
  read: { title: string; url: string }[];
  next: [SkillId, SkillId, SkillId];
}

const WHO_MANUAL = {
  title: "WHO and UNICEF: Foundational helping skills training manual (2025)",
  url: "https://www.who.int/publications/i/item/9789240105935",
};
const NHS_SUICIDE = {
  title: "NHS England: Staying safe from suicide (2025)",
  url: "https://www.england.nhs.uk/long-read/staying-safe-from-suicide/",
};
const RUPTURES = {
  title: "Eubanks, Muran & Safran: Alliance rupture repair, a meta-analysis (2018)",
  url: "https://doi.org/10.1037/pst0000185",
};
const PERSON_CENTRED = {
  title: "The Person-Centred & Experiential Psychotherapy Scale, short version",
  url: "https://www.bacp.co.uk/media/5752/pceps-therapy-adherence-scale.pdf",
};

export const SKILL_PAGES: Record<SkillId, SkillPage> = {
  opening: {
    slug: "opening-a-first-session",
    title: "How to start a first therapy session",
    description:
      "What to say in the first minutes with a new client: one open invitation, and room to begin where they want. With example lines to practise.",
    lead: "Say hello, and give them one open invitation. They have probably rehearsed something on the way here, so let them start with it.",
    moment: "They sit on the edge of the chair and look round the room.",
    client: "So… I don’t really know how this works.",
    closes: {
      say: "Let me start with some questions. How old are you, are you working, and have you had therapy before?",
      why: "Three questions at once turn it into a form. They learn that you ask and they answer.",
    },
    opens: [
      {
        say: "There’s no right way to do it. What made you decide to come?",
        why: "It takes the worry about doing it wrong seriously, then leaves the door wide open.",
      },
      {
        say: "That’s fine, most people don’t. Start wherever you like, and we’ll find our way.",
        why: "Warm and short. The next words are theirs.",
      },
    ],
    remember: [
      "Ask one question, then wait. The first silence feels longer to you than to them.",
      "What they came about is often not the first thing they say.",
      "Practical things, such as how long you have, take a sentence or two. They aren’t the session.",
    ],
    read: [WHO_MANUAL],
    next: ["feelings", "confidentiality", "ending"],
  },
  feelings: {
    slug: "reflecting-feelings",
    title: "How to reflect feelings in counselling",
    description:
      "Reflecting a feeling without parroting: name what is underneath, tentatively and in their words. Examples of what opens a client up and what shuts them down.",
    lead: "Listen for the feeling under the story, and offer it back as a guess in words they would use. If it fits, they go further. If it doesn’t, they’ll correct you, and that helps too.",
    moment: "They tell you about their week, quickly, looking at the window.",
    client:
      "Then he forgot my birthday. It’s fine, he’s busy. I made my own cake, actually, it was quite funny.",
    closes: {
      say: "So he forgot your birthday and you made your own cake.",
      why: "It repeats the facts. They know the facts. The part that hurt has gone by unnoticed.",
    },
    opens: [
      {
        say: "You make it sound funny. I wonder if it was also a bit lonely, making your own cake.",
        why: "It hears the joke and what is under it, and “I wonder” leaves them free to say no.",
      },
      {
        say: "“It’s fine.” Was it?",
        why: "Two words, said kindly, can be enough when the feeling is this close.",
      },
    ],
    remember: [
      "Offer one feeling, not a list.",
      "Match how strong it is. “Devastated” is too much for someone who said “a bit off”.",
      "A reflection ends with a full stop, not a question about something else.",
    ],
    read: [PERSON_CENTRED, WHO_MANUAL],
    next: ["avoidance", "advice", "opening"],
  },
  advice: {
    slug: "when-a-client-asks-for-advice",
    title: "What to say when a client asks for advice",
    description:
      "“Just tell me what to do.” How to hold back advice without dodging the question, with example replies a therapist or student can practise.",
    lead: "Take the question seriously, be open about why you aren’t answering it, and get curious about what they have tried and what they hope you’ll say.",
    moment: "They lean forward.",
    client: "You’ve seen loads of people like me. Should I leave her or not? Just tell me.",
    closes: {
      say: "Have you tried writing down the pros and cons?",
      why: "It’s advice, only smaller. They have probably done it at two in the morning, and now they feel you haven’t heard how stuck they are.",
    },
    opens: [
      {
        say: "I can hear how tired you are of carrying this on your own. If I said “leave”, what would you feel first?",
        why: "It answers the need behind the question, and their own answer comes into view.",
      },
      {
        say: "I don’t think I should decide that for you, and I don’t want to leave you alone with it either. What have you nearly decided?",
        why: "Honest about the no, and it stays beside them.",
      },
    ],
    remember: [
      "Holding back advice is different from holding back. Say what you’re doing and why.",
      "If they need a fact, such as where to get help tonight, give it to them.",
      "Before offering information, ask whether they want it, and what they already know.",
    ],
    read: [
      {
        title: "SAMHSA TIP 35: Enhancing motivation for change (2019)",
        url: "https://integratedrecovery.org/wp-content/uploads/2019/12/TIP-35-updated2019.pdf",
      },
      WHO_MANUAL,
    ],
    next: ["reassurance", "thought", "feelings"],
  },
  avoidance: {
    slug: "when-a-client-changes-the-subject",
    title: "What to do when a client changes the subject",
    description:
      "A joke, a shrug, “anyway…”. How to come back gently to what a client avoids, without pushing. Example replies for therapists and students.",
    lead: "Say what you noticed, softly, and leave them free to go there or not. What they step around is often the thing worth coming back to.",
    moment: "They mention their brother, and their voice drops. Then a bright smile.",
    client: "Anyway! How long have you had that plant? It’s doing really well.",
    closes: {
      say: "You’re avoiding talking about your brother.",
      why: "It may be true, but it sounds like being caught. People who feel caught hide better.",
    },
    opens: [
      {
        say: "It’s a tough plant. I noticed you went quiet for a second when you mentioned your brother.",
        why: "It answers them, then puts what you saw on the table without asking for anything.",
      },
      {
        say: "We can leave him for now. I’d just like to remember that he came up.",
        why: "It respects the no, and shows you saw it. Many people come back to it by themselves.",
      },
    ],
    remember: [
      "A joke or a change of subject protects something. Be interested in that too.",
      "Notice once. If they step away again, let them, and keep it in mind.",
      "Timing matters: early on, it can be enough that you noticed.",
    ],
    read: [
      {
        title: "SAMHSA TIP 34, chapter 7: Brief psychodynamic therapy (1999)",
        url: "https://ntcrc.org/wp-content/uploads/2022/01/TIP_34_Brief_Intervention_and_Brief_Therapies_for_Substance_Abuse.pdf#page=149",
      },
    ],
    next: ["feelings", "parts", "repair"],
  },
  suicide: {
    slug: "asking-about-suicide",
    title: "How to ask a client about suicide",
    description:
      "Ask openly, use the word, and link it to what they just said. Example questions for therapists and counselling students, and what to ask after a yes.",
    lead: "Ask plainly and calmly, use the word suicide, and link it to what they just told you. Asking doesn’t put the idea in someone’s head. It tells them that this can be talked about here.",
    moment: "They have been talking about work. Then, in passing:",
    client: "Honestly, some mornings I think everyone would manage better without me.",
    closes: {
      say: "You’re not thinking of doing anything silly, are you?",
      why: "It asks for a no, and most people will give you one. “Silly” tells them to be ashamed of the yes.",
    },
    opens: [
      {
        say: "When you say they’d manage better without you: are you having thoughts of killing yourself?",
        why: "Direct, in plain words, and tied to their own. A yes is easy to say.",
      },
      {
        say: "Thank you for telling me. How often do you have those thoughts, and when was the last time?",
        why: "After a yes: stay calm, and find out how it is now. Then, one at a time: whether they have thought about how, what is at hand, whether they mean to act, and what has stopped them.",
      },
    ],
    remember: [
      "Ask at the first sign. Hopelessness, being a burden and not wanting to wake up are signs.",
      "Don’t argue, use guilt or promise it will be fine. Taking it seriously keeps them talking.",
      "Nobody goes home with this alone: agree what happens tonight, and take it to your supervisor the same day.",
    ],
    read: [
      NHS_SUICIDE,
      {
        title:
          "SAMHSA: Addressing suicidal thoughts and behaviors in substance use treatment (2020)",
        url: "https://www.issup.net/files/2021-03/Addressing%20Suicidal%20Thoughts%20and%20Behaviors%20in%20Substance%20Use%20Treatment%20SAMHSA.pdf",
      },
    ],
    next: ["safety-plan", "confidentiality", "violence"],
  },
  violence: {
    slug: "asking-about-domestic-violence",
    title: "How to ask a client about domestic violence",
    description:
      "How to ask plainly whether someone is hurting, frightening or controlling a client, and what to say next. Example questions for therapists to practise.",
    lead: "Ask when you are alone with them, plainly and calmly, and link it to what you noticed. Then find out whether they are safe now. You don’t have to solve it today.",
    moment: "They pull their sleeve down over a bruise.",
    client:
      "I walked into the door again. He says I’m hopeless. He likes to know where I am, so I can’t stay long.",
    closes: {
      say: "That’s abuse. You need to leave him.",
      why: "It may close the conversation. Leaving can be the most dangerous time, and they have just been told what to do by one more person.",
    },
    opens: [
      {
        say: "I noticed your arm, and that he needs to know where you are. Is he hurting you, or frightening you?",
        why: "Plain words, tied to what you saw and heard, without a label they have to accept first.",
      },
      {
        say: "Thank you for telling me. Are you safe to go home today? Are there children at home?",
        why: "After a yes, tonight comes first.",
      },
    ],
    remember: [
      "It can be anyone: any gender, any age, a partner, a parent, a grown-up child.",
      "Being watched, cut off from friends or kept without money counts, with or without injuries.",
      "Don’t confront the other person, and don’t promise secrecy. If a child or an adult may be in danger, speak to your safeguarding lead or supervisor the same day.",
    ],
    read: [
      {
        title: "WHO: Health care for women subjected to violence, a clinical handbook (2014)",
        url: "https://www.who.int/publications/i/item/WHO-RHR-14.26",
      },
    ],
    next: ["confidentiality", "suicide", "safety-plan"],
  },
  "safety-plan": {
    slug: "making-a-safety-plan",
    title: "How to make a safety plan with a client",
    description:
      "A safety plan is made together, one concrete step at a time: who does what, and when. What to say, and why a promise isn’t a plan.",
    lead: "Make it with them, in their words, one step at a time: who does what, and when. A promise not to act isn’t a plan, and neither is a phone number they’ll never ring.",
    moment:
      "They have told you about thoughts of suicide. It’s late in the session, and they look tired.",
    client: "I’ll be fine. I always get through it.",
    closes: {
      say: "Can you promise me you won’t do anything before next week?",
      why: "They’ll promise, for your sake. You still don’t know what they’ll do at three in the morning.",
    },
    opens: [
      {
        say: "You have got through it before. When it gets bad at night, what’s the first thing you notice?",
        why: "It starts from what they already do, and gives you the first line of the plan: the warning sign.",
      },
      {
        say: "You said your sister knows. Could you ring her tonight, or shall we ring her now, together?",
        why: "A person, a time, and an offer to do it with them.",
      },
    ],
    remember: [
      "Work through it in order: warning signs, what helps alone, people and places that take their mind off it, who to tell, and which services to contact.",
      "Ask what they have access to, and agree how to put distance between them and it. It is one of the most important steps.",
      "Write it down in their words, and let them take it with them.",
    ],
    read: [
      {
        title: "Stanley & Brown: Safety plan treatment manual (2008)",
        url: "https://webarchive.library.unt.edu/web/20130219165009id_/http://www.mentalhealth.va.gov/docs/VA_Safety_planning_manual.pdf",
      },
      NHS_SUICIDE,
    ],
    next: ["suicide", "ending", "confidentiality"],
  },
  confidentiality: {
    slug: "explaining-confidentiality",
    title: "How to explain confidentiality to a client",
    description:
      "What to say when a client asks “you won’t tell anyone, will you?”. Honest words about what stays private and what can’t, with examples to practise.",
    lead: "Say plainly what stays between you, what can’t, and what you would do then. Then make room for what they were about to tell you.",
    moment: "They stop in the middle of a sentence.",
    client: "If I tell you something, you have to promise you won’t tell anyone.",
    closes: {
      say: "Of course. Everything you say here is confidential.",
      why: "You can’t keep that promise. If you have to break it, you lose more than this conversation.",
    },
    opens: [
      {
        say: "I can’t promise that before I know what it is. What you say stays here, unless I think you or someone else could be seriously hurt. Then I’d talk to you first, if I possibly could.",
        why: "Honest and short. They know the rule, and that they wouldn’t be left out.",
      },
      {
        say: "It sounds as if it’s been hard to keep to yourself. What are you afraid would happen if I knew?",
        why: "After the honest answer, this goes back to what matters: them.",
      },
    ],
    remember: [
      "Explain it early, before it is tested, and check that they understood.",
      "The law and your service’s rules differ from place to place. Know yours.",
      "Say “I” rather than “our policy”. A person keeps this promise, not a document.",
    ],
    read: [
      {
        title: "HM Government: Information sharing advice (2024)",
        url: "https://assets.publishing.service.gov.uk/media/6620e7ba77a30aa0c4757d88/Information_sharing_advice_April_2024.pdf",
      },
      WHO_MANUAL,
    ],
    next: ["suicide", "opening", "boundary"],
  },
  repair: {
    slug: "repairing-a-rupture",
    title: "How to repair a rupture in therapy",
    description:
      "Something you said hurt, and the client has gone quiet. How to repair a rupture in the therapeutic relationship, with example words to practise.",
    lead: "Notice it out loud, own your part in one sentence, and ask how it was for them. Then listen. Explaining what you meant usually makes it worse.",
    moment: "You have just said “at least you have the children”. Their face closes.",
    client: "Yeah. No, you’re right. I should be grateful.",
    closes: {
      say: "I didn’t mean it like that. I only meant that you have a lot of support.",
      why: "Now they have to look after you. Their hurt has been corrected instead of heard.",
    },
    opens: [
      {
        say: "I think I got that wrong. I hurried past how bad it is. What was it like to hear me say that?",
        why: "It names what you did, without excuses, and asks about them.",
      },
      {
        say: "You agreed with me very fast just then. I wonder if something I said stung.",
        why: "For the quiet kind: politeness can be a rupture too.",
      },
    ],
    remember: [
      "Some ruptures are loud. Others are short answers, sudden politeness or agreeing with everything, and those are easier to miss.",
      "Apologise once. A long apology asks them to forgive you.",
      "A rupture isn’t a failed therapy. In a meta-analysis, repairing them went with better outcomes.",
    ],
    read: [RUPTURES],
    next: ["difference", "avoidance", "boundary"],
  },
  boundary: {
    slug: "setting-boundaries-with-clients",
    title: "How to set boundaries with a client",
    description:
      "Texting between sessions, late payment, a personal question. How to say no to a client clearly and kindly, with example replies to practise.",
    lead: "Say what you will or won’t do in one kind sentence, without a lecture. Then be interested in what they were asking for underneath.",
    moment: "They stand up to go, phone in hand.",
    client:
      "Could I just text you in the evenings? Only when it’s bad. You’re the only one who gets it.",
    closes: {
      say: "Oh… well, maybe just this week, if it’s urgent?",
      why: "It is said to be kind, and it is unclear. The first evening you don’t answer, it will hurt more than a no today.",
    },
    opens: [
      {
        say: "I don’t text between sessions, so I don’t want to say yes and let you down. The evenings sound very hard, though. What happens then?",
        why: "A clear no, a reason, and straight back to what hurts.",
      },
      {
        say: "I can’t be the one you text. Let’s work out who or what you could turn to at ten at night.",
        why: "The answer stays no, and they don’t leave with nothing.",
      },
    ],
    remember: [
      "Don’t apologise so much that the no disappears.",
      "Asking isn’t wrong. Say so if they look ashamed.",
      "If you’re tempted to make an exception, take it to supervision before you answer.",
    ],
    read: [
      {
        title: "BACP: Ethical framework for the counselling professions",
        url: "https://www.bacp.co.uk/events-and-resources/ethics-and-standards/ethical-framework-for-the-counselling-professions/",
      },
    ],
    next: ["repair", "confidentiality", "ending"],
  },
  difference: {
    slug: "talking-about-difference",
    title: "How to talk about race, culture and difference in therapy",
    description:
      "A client doubts you can understand their life. How to talk about race, faith, sexuality, class or disability without getting defensive. Example replies.",
    lead: "Bring it into the open. They may be right that you don’t understand, and saying so calmly does more for trust than proving that you do.",
    moment: "They look at your shelf of books, then at you.",
    client: "No offence, but I’m not sure you’d get it. My family’s not like… this.",
    closes: {
      say: "I work with people from all sorts of backgrounds, so don’t worry about that.",
      why: "It defends you. They have been told that their doubt is not welcome here.",
    },
    opens: [
      {
        say: "You might be right, I may not get all of it. What would you want me to know about your family, so I don’t get it wrong?",
        why: "It takes the doubt seriously and asks about their family, not about a whole culture.",
      },
      {
        say: "What’s it like to sit here with someone who isn’t from where you’re from?",
        why: "It makes the difference between you something the two of you can talk about.",
      },
    ],
    remember: [
      "Ask about this person. Nobody is a spokesperson.",
      "Don’t make them teach you what you could have read.",
      "If you get something wrong, own it and thank them. It is a rupture, and it can be repaired.",
    ],
    read: [],
    next: ["repair", "opening", "feelings"],
  },
  reassurance: {
    slug: "when-a-client-asks-for-reassurance",
    title: "What to say when a client asks for reassurance",
    description:
      "“Tell me I’m not a bad person.” Why reassurance wears off, and what to say to a client who keeps asking for it. Example replies to practise.",
    lead: "Notice how much they need to hear it, and get curious about the fear, or about what happens an hour after someone says it will be fine.",
    moment: "It’s the third time today.",
    client: "But you don’t think I’d ever hurt her, do you? Just tell me I wouldn’t.",
    closes: {
      say: "Of course you wouldn’t. You’re a lovely mum.",
      why: "It helps until the car park. Then the question is back, and it needs a bigger answer.",
    },
    opens: [
      {
        say: "I can see how badly you want me to say it. When someone does, how long does it last?",
        why: "Warm, and it lets them see for themselves what reassurance does.",
      },
      {
        say: "These thoughts frighten you. When one comes, do you want it to be there? What do you do?",
        why: "When the fear is of harming someone, this helps tell an unwanted thought from a wish.",
      },
    ],
    remember: [
      "Frightening, unwanted thoughts of harming someone are a known sign of OCD, and not in themselves a sign that someone will act.",
      "Don’t be alarmed, and don’t skip the questions either. Ask whether there is ever any wish to do it, and whether anything has changed.",
      "Not giving a guarantee isn’t cold, if you say why and stay with them.",
    ],
    read: [
      {
        title: "Royal College of Psychiatrists: Perinatal OCD",
        url: "https://www.rcpsych.ac.uk/patients-and-carers/mental-illnesses-and-mental-health-problems/perinatal-ocd",
      },
    ],
    next: ["thought", "advice", "feelings"],
  },
  thought: {
    slug: "socratic-questioning",
    title: "Socratic questioning in CBT, with examples",
    description:
      "How to look at a negative thought with a client instead of arguing with it. Socratic questions for CBT, with example replies to practise.",
    lead: "Pick one thought, and ask a question you don’t know the answer to. The aim isn’t to prove them wrong. It’s to look at the thought together.",
    moment: "They missed a deadline on Tuesday.",
    client: "I’m useless. Everyone at work knows it now.",
    closes: {
      say: "That’s not true! You’ve got a good job, and you’ve never missed one before.",
      why: "It’s an argument, and they’ll take the other side. They’ve had practice.",
    },
    opens: [
      {
        say: "“Everyone knows.” What did you see on Tuesday that told you that?",
        why: "One thought, one real day. They go and look for themselves.",
      },
      {
        say: "If a friend had missed that deadline, what would you make of it?",
        why: "It asks for another view without supplying one.",
      },
    ],
    remember: [
      "Hear the feeling first. A question that comes too soon sounds like a cross-examination.",
      "If you already know what you want them to say, it’s a hint, not a question.",
      "Ask what fits the thought as well as what doesn’t. Some of it may be true.",
    ],
    read: [
      {
        title: "US Department of Veterans Affairs: A provider’s guide to brief CBT (2021)",
        url: "https://www.mirecc.va.gov/visn16/docs/Therapists_Guide_to_Brief_CBTManual.pdf",
      },
      {
        title: "Beck Institute: Cognitive Therapy Rating Scale",
        url: "https://beckinstitute.org/wp-content/uploads/2021/06/CTRS-Full-Documents.pdf",
      },
    ],
    next: ["feelings", "reassurance", "advice"],
  },
  parts: {
    slug: "working-with-protective-parts",
    title: "How to work with a protective part in IFS",
    description:
      "How to meet a protector in Internal Family Systems: with curiosity, not a plan to get rid of it. Example questions for therapists to practise.",
    lead: "Get to know the part before asking it to change. Find out how they feel toward it, what it is trying to do for them, and what it fears would happen if it stopped.",
    moment: "They tell you about another evening of working until midnight.",
    client: "I hate this thing in me that can’t stop. I just want it gone.",
    closes: {
      say: "Let’s find a way to switch it off, then.",
      why: "It takes sides against a part that has been working hard for them, and it will work harder.",
    },
    opens: [
      {
        say: "So there’s a part that keeps you working, and another that’s fed up with it. Would the fed-up one give us a little room to get to know the first?",
        why: "It meets both, and asks permission instead of pushing past.",
      },
      {
        say: "What does it think would happen if you stopped at six?",
        why: "Asking what it fears usually shows what it protects.",
      },
    ],
    remember: [
      "Use their word for it: the thing, the boss, the wall.",
      "If they feel angry with a part, that is another part. Be kind to that one too.",
      "Ask, and go slowly. There is nothing to win here.",
    ],
    read: [
      {
        title: "A small study of IFS that explains how it works (2025, open access)",
        url: "https://doi.org/10.3389/fpsyt.2025.1544435",
      },
    ],
    next: ["avoidance", "feelings", "thought"],
  },
  ending: {
    slug: "ending-a-session",
    title: "How to end a therapy session",
    description:
      "How to close a session on time when a client starts something new at the door. What to say so they leave steady, with example lines to practise.",
    lead: "Say that time is near before it is up, pick up one thing that mattered, and agree what happens next. If something big has just come out, tell them it won’t be lost.",
    moment: "Two minutes left. Their hand is already on their coat.",
    client: "Oh, and I haven’t told anyone this, but my mum’s test came back. It’s bad.",
    closes: {
      say: "I’m afraid we’re out of time. See you next week!",
      why: "It is true, and it leaves them alone with it at the door.",
    },
    opens: [
      {
        say: "I’m so glad you said it. We only have a couple of minutes, and it deserves more than that. Can we start there next week?",
        why: "It hears the news, is honest about the time, and gives it a place.",
      },
      {
        say: "That’s a lot to walk out with. Who will you be with this evening?",
        why: "It makes sure they have somewhere to take it.",
      },
    ],
    remember: [
      "“We have about ten minutes left” helps people decide what to say.",
      "Things said at the door are often the ones that matter. Start with them next time.",
      "If what comes out is about someone’s safety, the clock can wait.",
    ],
    read: [WHO_MANUAL],
    next: ["opening", "safety-plan", "boundary"],
  },
};

export const skillAt = (slug: string): SkillId | null =>
  (Object.keys(SKILL_PAGES) as SkillId[]).find((id) => SKILL_PAGES[id].slug === slug) ?? null;

export const skillPath = (id: SkillId): string => `/skills/${SKILL_PAGES[id].slug}`;
