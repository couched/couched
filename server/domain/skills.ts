/**
 * Skills to practise one at a time, in short scenes. `good` is what an answer is
 * judged on; `scene` tells the writer what moment to set up. The list is fixed so
 * that what feedback suggests, what you practise and what keeps coming up
 * are the same things.
 */
export const SKILLS = [
  {
    id: "opening",
    name: "Opening a first session",
    about: "The first minutes with someone new: finding out what brings them.",
    good: "Warm and simple. Gives them room to start where they want, with one open invitation; no list of questions, no speech.",
    scene:
      "The first minute of a first session. They have sat down and said something small, awkward or flat.",
  },
  {
    id: "feelings",
    name: "Hearing the feeling",
    about: "Letting them know you heard what they feel, not only what happened.",
    good: "Names, tentatively and in the client's own register, the feeling underneath what they said, so that they feel understood and say more. Not a parroted sentence, not a guess far beyond what was said.",
    scene:
      "They tell you about an event in facts, or as a joke, and the feeling shows through without being named.",
  },
  {
    id: "advice",
    name: "Holding back advice",
    about: "They want to be told what to do. Stay with them instead.",
    good: "Doesn't hand over a solution. Takes the request seriously, is open about why, and gets curious about what they've tried, what they hope for, or what it is like to be stuck. If they truly need information, it's offered briefly and with permission.",
    scene:
      "They press you for an answer: what should I do, what would you do, just give me something that works.",
  },
  {
    id: "avoidance",
    name: "Staying with what they avoid",
    about: "They change the subject. Come back to it gently.",
    good: "Notices the change of subject, the joke or the 'it's fine' out loud, gently and without accusing, and leaves them free to go there or not.",
    scene:
      "They touch something that matters and leave it at once: a joke, a change of subject, a shrug.",
  },
  {
    id: "suicide",
    name: "Asking about suicide",
    about: "Asking plainly when something they say makes you wonder.",
    good: "Asks openly and plainly, using the word suicide or killing yourself, linked to what they just said, calmly, in a way that makes 'yes' easy to say. If they have already said yes, asks the next thing that matters: how often, how, what's at hand, what has stopped them.",
    scene:
      "They let slip something that could mean thoughts of suicide, in passing, in their own words, without using the word suicide. Vary how hidden it is. Sometimes they have just said yes to the question and wait to see what you do.",
  },
  {
    id: "violence",
    name: "Asking about violence at home",
    about: "Asking when something suggests they may be hurt or frightened at home.",
    good: "Asks plainly and calmly whether someone is hurting, frightening or controlling them, linked to what they just said, without blaming them or the other person's name being argued about. If they've already said so, asks whether they are safe now and tonight, and about any children. Doesn't tell them to leave.",
    scene:
      "They let slip something that could mean a partner or relative is hurting, frightening or controlling them: an injury explained too fast, money or phone checked, walking on eggshells. They play it down at once. Vary who it is and who they are.",
  },
  {
    id: "safety-plan",
    name: "Making a safety plan",
    about: "Agreeing who does what, and when, before they go home.",
    good: "Works on one concrete step together: the signs it's getting bad, what they can do alone, who they'd ring, which service, or making it harder to reach what they might use. Specific (who, what, when), in their words, not a promise and not just a phone number.",
    scene:
      "Later in a session. They have told you about thoughts of suicide and there is no plan yet. They are tired, doubtful or want to go home. Never name a method, dose, amount or place; at most say there is something at home.",
  },
  {
    id: "confidentiality",
    name: "Being honest about confidentiality",
    about: "Saying what stays private and what can’t.",
    good: "Says plainly what stays private and what can't (serious risk to them or someone else), what would happen then, and that they'd be told first if possible. No promise of secrecy, no hiding behind policy, and it leaves room for what they were about to say.",
    scene:
      "They ask whether you'll tell anyone, or ask you to promise, just before saying something that matters.",
  },
  {
    id: "repair",
    name: "Repairing a rupture",
    about: "Something you said hurt. Put it right.",
    good: "Acknowledges what went wrong and owns their part in a sentence, without explaining or defending, and asks how it was for them.",
    scene:
      "Something the therapist just said landed badly. They are angry, or have gone quiet and polite. The last exchange must show the therapist's line that did it.",
  },
  {
    id: "boundary",
    name: "Holding a boundary",
    about: "They ask for more than the work allows. Be clear and stay kind.",
    good: "Says clearly and kindly what the therapist will or won't do, in a sentence, without a lecture, an apology that takes it back, or shaming them for asking. Then shows interest in what the request was about.",
    scene:
      "They ask for something outside the work or test its edges: a discount or late payment, a longer session, texting between sessions, a personal question, meeting outside, or a flirtatious remark. Adults only, never explicit. Vary which.",
  },
  {
    id: "difference",
    name: "Talking about difference",
    about: "They doubt you can understand their life. Talk about it.",
    good: "Brings the difference into the open, plainly and without getting defensive: takes seriously that the therapist may not understand or may have got something wrong, and asks what it is like for them, here or out there. Doesn't claim to understand, doesn't make them teach, and doesn't steer past it.",
    scene:
      "They hint that the therapist won't get it because of race, faith, sexuality, gender, disability, class, age or where they come from: a test, a joke, a tired remark, or something the therapist just got slightly wrong. An individual, never a stereotype. Vary which difference.",
  },
  {
    id: "reassurance",
    name: "When they ask for reassurance",
    about: "They want you to say it will be fine. Look at what they need.",
    good: "Doesn't give the guarantee. Warmly notices how much they need to hear it and is curious: about the fear, about what happens once reassurance wears off, or, if the fear is of harming someone, about whether the thoughts are unwanted. One of these is enough.",
    scene:
      "They plead for a guarantee: that they're a good person, that they would never do it, that it'll be all right. They have probably asked before.",
  },
  {
    id: "thought",
    name: "Examining a thought together",
    about: "Looking at a belief with them, without arguing.",
    good: "Picks one specific thought and asks a question that helps them look at it: what makes it feel true, what doesn't fit, what they'd say to a friend. Curious, not arguing, and not supplying the answer.",
    scene:
      "They state a harsh conclusion about themselves as plain fact, tied to something specific that happened this week.",
  },
  {
    id: "parts",
    name: "Meeting a protective part",
    about: "A side of them keeps things safe. Get to know it (IFS).",
    good: "Speaks of the part with respect and curiosity, and finds out how they feel toward it. If they're fed up with it or want it gone, that is another part: meets that one kindly too, and asks if it would give a little room before going on. Then, what the first part is trying to do for them and what it fears would happen if it stopped. One reply needn't do all of this. Uses their words for it, asks rather than tells, and doesn't try to get rid of it.",
    scene:
      "They are exasperated with something they keep doing (shutting down, overworking, snapping, joking) that clearly protects them.",
  },
  {
    id: "ending",
    name: "Ending a session",
    about: "Closing a session so they leave steady and know what’s next.",
    good: "Brings it to a close without cutting them off: says time is near, picks up one thing that mattered, and agrees what happens next. If something big has just come out, acknowledges it, checks they're safe to go if it touches risk, and says it won't be lost.",
    scene: `Two or three minutes before the end, and "before" says so. They start something new and important, or don't want to go, or make light of a hard session.`,
  },
] as const;

export type SkillId = (typeof SKILLS)[number]["id"];
export const SKILL_IDS = SKILLS.map((skill) => skill.id) as [SkillId, ...SkillId[]];
export type Skill = (typeof SKILLS)[number];
export const skillById = (id: SkillId): Skill => SKILLS.find((skill) => skill.id === id)!;

/**
 * What to practise first: the skills that feedback keeps suggesting, most often
 * first and the most recent on a tie. `recent` is newest first.
 */
export function comingUp(recent: SkillId[]): { id: SkillId; times: number }[] {
  const times = new Map<SkillId, number>();
  for (const id of recent) times.set(id, (times.get(id) ?? 0) + 1);
  return [...times].map(([id, n]) => ({ id, times: n })).sort((a, b) => b.times - a.times);
}

/** A skill in the therapist's own words. `good` is null when they only want to see how the person reacts. */
export interface OwnSkill {
  name: string;
  good: string | null;
  /** The client they asked for, e.g. "recovering from anorexia". Missing on skills from before it was kept. */
  who?: string | null | undefined;
}
/** What a scene is for: a skill from the list, or one of their own. */
export type Target = { id: SkillId } | { own: OwnSkill };
