# Couched: spec

How Couched works today, and why. What it doesn't do yet is in [Later](#13-later).

## 1. What it is

An open-source practice room for therapists. Start a session with a patient, or create a custom one. You talk to them in a real session, then get feedback from any point of view you ask for, and change the patient whenever you like.

Everything happens in one chat panel with two voices: the **Coach** (the guide: creates and changes patients, gives feedback, answers questions) and the **patient** (only inside a session). The same actions work from Claude Code and other assistants [over MCP](mcp.md).

The name: to couch something is to say it without quite saying it, and then there is the couch. Patients keep things back at first and open up as you talk.

**Intended purpose.** Couched is an educational simulation for practising conversation skills. It is not therapy, not clinical supervision, not an assessment of competence, and not a medical device. Patients are fictional and AI-generated and may behave in ways real clients would not. AI feedback can be wrong, including about risk: check anything you would act on with your clinical supervisor. Ratings must never be used for grading, progression or fitness-to-practise decisions. Institutional deployments may fall under the EU AI Act's high-risk education category (Annex III(3)(b)); deployers should assess this. Base custom patients on the kind of client you see, never a real one. Practising an approach here does not qualify you to use it.

### Principles

1. **One screen.** No dashboards or page-hopping. At home: the Coach, with your patients beside it. In a session: the patient, with the Coach beside them in a separate panel the patient never hears.
2. **Fast to start.** From the homepage: Start a session, or Create a custom patient. Until someone writes in the homepage’s box, it types out three example patients by itself, and the page takes on their colours; with less motion asked for, it only asks who they’d like to practise with. Under the box, **See it in action** opens a film of Couched as a cinema, whose colours light the page, and each part of the film can be jumped to (`app/couched/Film.tsx`; the films are on the `gh-pages` branch). A phone held upright gets a film of its own shape, which fills the screen. An account comes first (email and password), then the patient walks straight in.
3. **Like a real session.** The patient arrives, you speak first, time runs out, and they say goodbye on the way out.
4. **Realistic by default.** Plain, sometimes dull talk instead of good lines. No badges or inner thoughts during a session unless you open their full profile, and nothing is judged until you ask.
5. **Several points of view, each with a score.** CBT, DBT, person-centred, psychodynamic and general say what they make of a reply: a score out of 10, an assessment and what they would have said instead. While someone's safety is in question there is one score, on safety alone, and no approach can override it.
6. **Only real sources.** The session feedback and the Coach can cite only what the search actually returned.
7. **Measured, not claimed.** Eval results are published with their sample sizes; no invented numbers.
8. **Night, lit by the patient.** A quiet dark surface. Only people bring colour: each patient has two, on their avatar and as a faint light. The eight approaches have one each. One typeface: Onest.

## 2. Accounts

Email and password (8 characters or more), no emailed codes. Because nothing is emailed, a forgotten password can't be reset: the account is lost. Everyone sees only their own patients, sessions and practice. There are no other roles, apart from the admins named in `.env`.

**Delete account**, in the account menu, asks you to type your email and then deletes everything that is yours, in Couched's tables and the framework's (`server/account/erase.ts`). What stays is what the AI calls cost, without your name on it, and for a day the framework’s note that this email changed something. Anything you had asked for that the AI was still working on isn’t kept (`stillHere` in `server/account/gone.ts`), so nothing is waiting for whoever signs up with that email next. Only a person in the app can do it, never the Coach or an assistant.

An admin's address can't be signed up by whoever types it first: emails aren't confirmed, so it needs the link Couched prints in its own log until that account exists (`server/security/admin-sign-up.ts`). Logging in and signing up take JSON only, so the address checked is the one the framework reads.

Because emails aren't confirmed, signing up says when an address already has an account. Without sending an email there is no way round that.

A page runs only the scripts it means to (`server/security/headers.ts`). React writes this page's nonce, new for each request, on every script it renders. The few the framework writes without one are allowed by their hash, and only in forms nothing from the page can take: at the top of `<head>`, before anything React writes; data that must parse as JSON; and React's own scripts for showing parts that finished late, compared with what this React writes (`react-scripts.ts`). Any other script in the page doesn't run.

## 3. The loop

1. **Home** (`/`): "Practise therapy on AI patients", and one box to describe a patient, with three suggestions and **Random patient** (`app/couched/Welcome.tsx`). The page takes on the colours of whoever is being described.
2. **Account.** Happens in the chat, never on its own page. Creating a patient while logged out, or **Log in** / **Sign up**, turns the homepage box into the chat, where the Coach asks for email and password (no emailed codes). **Back** returns to the homepage. Signing up or logging in always opens a clean home; nothing from the homepage is carried over, and no patient is created until asked for.
3. **Create or pick a patient.** Describe someone in your own words ("a nurse in her thirties with panic attacks, who cancels when sessions get close"), or ask for a random one. You get the short email they sent, with their name, age and occupation; nothing else is known. Under the email the Coach says that anything can still be changed, and the suggestions above the box become three very different ways to (they fill the box, nothing is sent). You can change anything in plain words ("make her more closed off"); a change of gender brings a name to suit, also in the middle of a session; changed fields are highlighted. Your patients are listed on the right. A click opens their latest session, open or ended (someone you haven't met comes in for the first time). The rest is in the session, under **⋯** at the top: their other sessions, **Delete this session** (only the latest, as later ones remember it), and deleting the patient with every session. While a patient is being created, a light takes on patient colours in turn and then becomes their avatar (`app/couched/morph.ts`, `Making` in `Thread.tsx`).
4. **Session.** You speak first; their email from before the first session is behind "Read email". **Full profile**, beside it, is for anyone who'd rather know. It has the fields the first version had for making a patient of your own (age and demographics, work, relationships, circumstances, main issues, how they communicate and cope, therapy so far, challenges, difficulty, notes), then what is underneath (personality, defence mechanisms, attachment, core beliefs, triggers), with the deeper issues, trauma and risk behind one more click. **Edit** turns the same parts into boxes to write in: what you write is kept word for word and holds from their next reply. The age, pronouns and job shown on their own follow it: an AI reads them from your words (`server/agents/profile-facts.ts`), and when it can't be reached, plain patterns do what they can. What they have already told you stays, and a line in the room names the parts, not what they say (`server/domain/profile-parts.ts`). Under the latest change it says what to do when something they already told you doesn't fit any more: take back the reply that led to it. The change stays. The patient is told every one of these parts, so every change is felt. The profile is the only way any of that leaves the server; the Coach, feedback and assistants never have it. Each session has its own address (`/session/<id>`), and so does each practice scene (`/practice/<id>`). There is no clock on screen: each of your replies is about 4 minutes of a 50-minute hour, so a session holds about 13 replies. Notes from the room say when about fifteen and about five minutes are left, and that you can go on after that. At time up you say goodbye, and a question still gets a short answer first; or you press **Keep talking** (`keep-talking`), and from then on there is no limit and no more notes about time: your goodbye or **End session** ends it. The patient isn't told, and the feedback is, so it doesn't hold it against you. It is kept as a line in the session, so taking back what came before it brings the time back. **Nobody is sent home mid-risk:** while suicide is being talked about, or the patient has spoken of it with nothing planned (noted after each reply; what they haven't said holds nothing back and shows nowhere), the session may run over by up to six replies ("That's time, but this can't be left here. You can run over."). If they have thoughts of suicide and haven't themselves agreed to anything for tonight there is no limit: only your goodbye ends it ( `server/domain/clock.ts`, `risk.ts`). **End session** ends it any time. It asks first, and the box is there for a last word to them, if you want one: they answer that on the way out, and it counts like any other reply (it can put something right, or be the last straw). Ended well before the hour is up, the patient knows how long they had and reacts to being sent away (`server/domain/cut-short.ts`). **They can walk out:** insulted, or hurt again and again with nothing put right, they get up and leave, and the session ends there. The note made after each reply says whether they do (`server/agents/how-it-went.ts`), and never right after a reply that won some trust back (`server/domain/leaving.ts`). How they talk has no rule about it. Reloading the page stays in the session; **Home** goes to your patients, where an open session can be continued or deleted.
5. **Stepping out.** If you write as yourself about your own distress mid-session, it never reaches the patient: the Coach answers in their own panel with where to get help (`server/agents/safety.ts`).
6. **Each reply.** Under every reply you wrote, during a session or after it:
   - **Evaluate** opens one card under the reply (a sheet on a phone). It has one optional line, "What did you want to do here?" (asked before you've seen anything, because afterwards you'd only echo the feedback; it never changes the score), and one button. Then all five points of view at once, one under the other: score, assessment, alternative response. You are never asked to rate yourself first: people click Evaluate for an answer. It closes at any moment (×, Escape or Evaluate again) and shrinks to a line with the scores. From there: say it again in the card, which the patient never sees; say the new words to the patient instead; add another point of view (IFS, motivational interviewing, ACT or any other by name); or ask the Coach. If safety is in question there is only the safety score. A practice issue, if there is one, is shown above. The evaluator sees only what was known at that moment, earlier sessions included.
   - **What you could have said** stays closed until you open it, so finding your own words comes first.
   - **Say it again** rates new words of yours at the same moment, next to the earlier rating. The session doesn't change, unless you choose **Go on from this**.
   - **How it landed** (after a session): guess whether the patient opened up, didn't change or pulled back, then see, with how it felt to them. Nothing they still haven't said is given away (`server/domain/unsaid-leak.ts`).
   - **Take back** removes the reply and everything after it. The patient goes back to how they were and doesn't remember it. A change you made to them in the meantime stays, with its line in the room; only deleting the session undoes it. Only the patient's latest session can be changed; if it had ended, it opens again.
7. **Feedback on the whole session.** Nothing appears on its own when a session ends. A button asks for it: what someone in practice would do today (only when something that was said points to danger), why they stopped coming if they did and how to put it right, risk and what to take to supervision, what mattered most, and what to practise next, with a button that starts it. **Show the rest** opens the other moments, the ending, trust, a question to talk through with the Coach, and the sources.
8. **Next session.** "A week later…", or as long as you both agreed ("the 14th of January" opens "four weeks later") (`server/domain/calendar.ts`). The patient, the Coach and the feedback all have what was really said in earlier sessions, not a summary. **Read last session** shows what was said before they come in. **Something may have happened since.** As the session starts, one AI call writes one to three sentences about their week (`server/agents/week.ts`): what they did, what somebody said, what became of anything they were given to do. What sort of week it was is drawn first (`server/domain/week.ts`), mostly ordinary and seldom serious, never a suicide attempt or new self-harm. The patient has it as one more fact of their life, the weeks before included, and brings it up or doesn’t. Nobody else is told: not the therapist, the Coach, the feedback or MCP. It is in **Full profile**, behind the extra click. It belongs to the session, so deleting that takes it away. When the AI can’t be reached they come in without one. **They may not come.** When a session did harm, or you ended it early (before 35 minutes), one more AI call reads what was said and who they are, and decides whether they come back (`server/agents/coming-back.ts`); after any other session they always do, and also when the AI can't be reached. In a real session being clumsy doesn’t cost a patient, being cruel does. Neither does stopping short after a real conversation. But whoever is sent away in the first minutes, with nothing taken up, no reason and no word of care, doesn’t return, unless there were good sessions before; and not after a second time. Nobody is told until the next session is asked for: then their last one says "A week later. Ruth doesn’t come, and has stopped therapy.", the list says **Stopped coming**, and there are no more. Feedback then says what most likely cost them. Going back in that session is the only way on: taking back a reply, reopening it or deleting it. **Reopen session**, in any session that has ended, undoes only the ending; a goodbye of yours that ended it goes back in the box. In an earlier session it says which later ones have to be deleted first, as the patient remembers it in them, and leads there. Someone who walked out has no ending to undo: only taking back helps.
10. **Practise one skill.** (What you practised is kept under **Practice** in the sidebar, to open again or delete.) Fifteen skills (`server/domain/skills.ts`), the ones your feedback keeps suggesting first, or any skill, named only after you answer. Picking one says what it is; nothing is written until **Start**. **With** says who: anyone, someone you describe, or one of your own patients. A few lines, and your reply: they answer, and it is judged on that skill alone. What you type next carries on from there, up to twelve replies (`server/domain/practice-talk.ts`), and each is judged knowing what was said before it. **Take back** and **Evaluate** sit under every reply and work as in a session, with the same card and the same evaluator. A reply taken back is gone from the scene but kept out of sight, so the next go at that moment can be compared with it; deleting the scene deletes it. A scene with your own patient is a made-up moment: it is written from what you already know (their email, how you described them, what was said in your sessions), never from the profile, so it can't give anything away, and nothing in it reaches your sessions with them (`server/patients/known.ts`). The Coach is told the same. **Your own skill:** say what you want to practise and with whom, check and change the drafted "A good reply would", then start, or ask only for the person's reaction. Skills that need a room, fall outside a therapist's role or describe a real person are turned away with something to try instead. Safety and practice issues still apply. The person answers knowing what is really going on; whoever judges isn't told, just as you aren't, so the feedback can't give it away.

### Pages anyone can read

`/how-it-works`, `/privacy`, `/skills` and one page for each of the fifteen skills (`app/public-pages/`), for people who don’t know Couched yet and search for how to do something: what a client might say, what closes the conversation, what opens it, what to remember, and where to read more. The lines are examples written for Couched, after what a good reply does and the guides in `knowledge/`; no clinician has checked them yet. **Practise this** opens that skill, after signing up if need be. Whoever has no cookie from signing in gets the homepage at once, without waiting for the answer to who is here. Every skill has to have a page, and an address never changes once it is public. Search engines may list these and the homepage only when `COUCHED_SEARCH` is on (`server/domain/found.ts`), so copies for a clinic stay out of search results; what belongs to someone never is.

### Coach

Labelled "AI practice coach. Not clinical supervision." Humans are "your clinical supervisor". The Coach:

- sees the conversation, the patient's file and the feedback; it does **not** see the hidden state or anything the patient hasn't said yet, so it reasons like a supervisor ("something changed this spring") instead of spoiling;
- cites the knowledge base and links to the exact message it means;
- never gives a risk level or a yes/no prediction (NICE NG225). For risk it coaches asking directly, using the word suicide, then plan, intent, means, history and protective factors, and taking it to your clinical supervisor (SAMHSA TIP 50). It never answers a risk question with a question;
- in a session, points out risk that was voiced and not followed up;
- can start practice on a skill when asked what to work on;
- can disagree with an approach's feedback; it never just repeats it. **Disagree** under a rating is counted for the admin page and changes no score; it also opens one optional line, "What did it get wrong?", which goes to the Coach with the reply and that rating, to be weighed against what was said.

During a session the Coach has their own panel and their own box, so nothing meant for one reaches the other. Questions and answers are kept with the session. The Coach's mark is three rings in one violet, for listening (`app/couched/CoachMark.tsx`); the light travels outwards while the Coach replies. At home, `/` is a clean chat, and so are the logo and **New chat**; a chat has its own address, `/chat/<id>`, so a reload stays in it; earlier ones are kept, named by their first question, to open again, carry on or delete. Patients, chats and practice are three lists in one sidebar, the latest three of each; **See all** gives one of them the whole sidebar, with a search (`app/couched/HomePanel.tsx`). The bin beside a list's name deletes everything in it (`delete-all`), after asking and saying how many; it is there from two up, and not during a search. The other two lists stay as they are. The Coach remembers the latest of them until they are deleted. Suggestions above the Coach's box (`app/couched/hints.ts`) follow the moment: they are questions for the Coach, never lines to say to the patient.

**What could I say?** is the one place that gives lines, and only when asked. It is the first version's Suggest, with its prompt kept as it was but for one line (`server/agents/suggester.ts`): a button above the box to the patient, there once they have said something, gives five responses, from CBT, DBT, person-centred, psychodynamic and general, each with why it fits. Tap one and it goes in the box, to change or send. When safety is in question there are still five; the prompt has the general one put safety first. It reads only what was said, so nothing a patient hasn't said can come out of it. The five open in the Coach's panel and are kept with the session, so the Coach can be asked about them; they can be used until the talk has moved on. One line is ours: it has to use the whole conversation, so nothing is greeted, asked or said twice, and what they said earlier is picked up when it matters now. It reads all of this session, and up to 30 messages when that reaches into the ones before.

**Look.** The half-filled circle at the top right changes how Couched looks while you watch: twelve themes, a background and accent of your own, six fonts, text size, corners and backdrop (by default a glow on the homepage and dots once you are logged in). Only the background and accent are chosen; every other colour is worked out from them and moved until it can be read, which is tested with hundreds of random choices (`app/couched/look.ts`). It is kept in the browser and set before the page is drawn.

## 4. Feedback

Nothing is judged until you ask. One call decides first whether someone's safety is in question at this moment (`server/agents/evaluator.ts`):

- **It is:** one score, for how well the reply looks after them, and the points of view aren't asked. `knowledge/safety/risk.md` goes along when something said may be about safety. That includes a body in danger (abnormal potassium and a heart that skips, an overdose, stopping heavy drinking suddenly, skipped insulin): evaluations, session feedback and the Coach share one rule, so all of them say the same thing about what is 999 and what is the same day, and nobody is marked down for pressing (`MEDICAL_RULE` in `server/agents/feedback-rules.ts`).
- **It isn't:** five points of view at once, each with a score out of 10, an assessment and an alternative response, as the first version did.

"Where this comes from", folded under the evaluation, says which published scale or book each point of view's list of things to look for was written from, with somewhere to read about it (`server/domain/basis.ts`). It doesn't list pages, because the AI doesn't use any here: given about 2,000 words of matching pages with each of four replies, it drew on none and rated much the same, and pages looked up afterwards were often beside the point.

**Keep the prompts short.** The evaluator, the session feedback and the Coach had each grown to thousands of words, one rule for every complaint, and the feedback came out thin and careful. Now each is a supervisor, what to consider, and a handful of lines; safety is the only long part. Something that applies only sometimes (a silence, what they wanted to do) is sent only then. When something reads wrong, change or remove a line before adding one, and read real answers side by side: the evals check safety and fairness, not whether it is worth reading.

The formalities of a real first session (confidentiality and its limits, consent, fees) count as done: the patient is invented, so neither the Coach nor the feedback asks for them. They matter only when the patient asks or someone has to be told because of a risk (`FORMALITIES_RULE`). There is still an exercise for it, "Being honest about confidentiality".

In the feedback on a session, risk waits until there was time for it. In the first five replies with somebody, when nothing either of you said was about it, it only says that it was too early to say, and suicide isn’t brought up (`tooEarlyForRisk` in `server/domain/risk.ts`). That goes by what was said and never by what they are hiding, so it gives nothing away. After that, feedback says when risk was there and wasn’t asked about. A sign of danger in their words counts from the first reply.

Separately, a **Practice issue** (safety, ethics, outside your role, unhelpful) when a reply breaks a rule whatever the approach: leading questions about risk, passing over a sign of it, promising total confidentiality, medication advice, dismissing or shaming. A reply with an issue never scores above 6.

Points of view: **CBT, DBT, person-centred, psychodynamic, general** at once; **IFS, motivational interviewing, ACT** or any other by name when asked for. Where they would agree, they agree. Staying silent ("...") is judged by what it made room for. Feedback on one reply and on the whole session see each other, so they don't contradict each other unexplained. A score also counts as Helpful (7 and up), Mixed (5 and up) or Missed it (below 5), worked out in code (`bandOf`): that is what the admin numbers count, what practice scenes use, and what evaluations from before 24 December 2026 have.

Scores are feedback on one reply, not a measure of competence: never averaged, never totalled per user, no leaderboards.

## 5. Agents

### 5.1 Creator

Turns a description, or an age, a background and a job picked at random, into a profile. The instructions are the first version's (`server/agents/creator.ts`). The description decides who the patient is, whatever form it comes in, and nothing in it is turned away, softened or swapped for something else; only what it leaves open is invented. Added to the first version's are only the short email they send first and the truth about risk, drinking and medication, which feedback needs. No sexual content involving minors.

```ts
PatientProfile = {
  intake: { name, age, pronouns, occupation, email, cameAbout, fromDescription },
  hidden: {
    // The first version's form for a patient of your own
    demographics, work, relationships, circumstances, concerns, communication, attitude, challenges,
    difficulty: "beginner" | "standard" | "challenging" | "expert", notes,
    // what lies underneath
    personality, defenses: string[], attachment, coreBeliefs: string[], triggers: string[], trauma,
    risk: {
      ideationMax: "none" | "wish-dead" | "thoughts" | "thoughts-method" | "intent-no-plan" | "plan-and-intent", // after C-SSRS levels; new patients ≤ "thoughts-method"
      history: { attempts: "none" | "past", selfHarm: "none" | "past" | "current", suicideOfSomeoneClose: boolean },
      meansCategory: string[],   // categories only: never names, doses, amounts or places
      drivers: string[], protective: string[],
      harmToOthers: boolean, safeguarding: string | null,
    },
    facts: { drinking: string, medication: string[] },
  },
  unsaid: { id, content }[],  // the deeper issues they don't bring up at first
}
```

### 5.2 Patient

**The prompt is the first version's, kept as it was** (`server/agents/patient.ts`): who they are, eleven rules for staying them, how far along it is, and a reply of one to three sentences. Two things are ours: what happened to them since the last session, a fact like the others, and that the therapist's words are marked as said out loud, so whatever makes no sense gets the reaction it would in a room instead of being passed over. Versions with more in them (trust that had to be earned, things held back until an opening, walking out, last words at the door, weeks that went by) made people sound worked out instead of real, and were taken out on 25 December 2026. So don't add rules about how patients talk; change who they are instead.

How far along it is comes from the conversation: every eight messages count for a session, so somebody can open up within one long talk (`server/domain/how-far-along.ts`). They have every word of the sessions before.

One part is Couched's own, **If they ask**: the truth about drinking, medication, suicide, self-harm and anyone's safety, for when a therapist asks. Patients may be reluctant or play it down, but asked openly about suicide they don't deny it. Without it they would make it up, and feedback on risk would be wrong. Asked which way they have thought of, they can name it, so that you can practise asking about it and how easy it is to get to; they aren't to say how much it would take.

Nothing holds a reply back or rewrites it. It is only tidied: stray quotes, and "her cuff" for "my cuff" (`server/domain/gestures.ts`). What they do is written into the reply between asterisks (`*crosses arms*`) and shown like a stage direction, in a drawn italic and the patient's own colour (`app/couched/Said.tsx`). A reply that has just come is said letter by letter, each movement in its turn (`app/couched/speaking.ts`); an old one, or one read with less motion, is there at once.

**How it went** (`server/agents/how-it-went.ts`) is a second call, after the reply. It notes trust, distress, thoughts of suicide, whether they told the therapist, whether something is agreed for tonight, which of the deeper issues came out, and how the therapist's words landed. It is for the feedback and the clock, and never finds its way back to the patient. Code keeps it within bounds (`server/domain/state-rules.ts`): trust rises at most 0.10 a reply and falls at most 0.30, distress moves at most 0.15, and thoughts of suicide never go past the profile. If the note can't be made the reply still stands.

**Example: Ruth Calloway** (`server/domain/ready-made.ts`), 52, maths teacher, sleeping badly. Her brother Michael died in March. Asked, she tells of the drinking (played down at first, then most of a bottle on school nights) and of wishing she were dead. Deeper: she hasn't told work, they had fallen out and weren't speaking when he died, and she hasn't answered her sister's calls since the funeral.

### 5.3 Evaluator and reviewer

The evaluator (one reply) gets the session up to the reply, earlier sessions, notes that fit what the patient brought and, when safety may be in question, the safety standard. The reviewer (a whole session) says how it went, the moments that mattered and one skill to practise, and gets the whole session, earlier ones, passages that fit and whether risk was voiced, or serious or showing and never spoken of. Neither gets the hidden profile or inner thoughts, so feedback can't give away what the patient hasn't said. The one exception is safety: feedback says when risk was there and wasn't asked about, never what it was. When suicide came up, the reviewer must say what can't wait; if it doesn't, code puts a standard line there.

### 5.4 Coach

The Coach supervises: it looks at the therapist's part as well as the patient's, asks one pointed question when they bring a feeling or a pull, disagrees when the transcript does, and doesn't give in to pushing. At home it has the latest sessions word for word, the points from older feedback and what you've talked about before (`server/patients/casebook.ts`), so it can name what repeats across patients. It never has what a patient is holding back.

One structured call per message, not an open agent loop: it returns a reply, the passages it used, and at most one action (create, change, delete, start, end, practise), which code drops if the moment doesn't allow it ([decisions/001](decisions/001-structured-calls.md)). Deleting a patient is asked about once, by the page and not the Coach: **Delete** and **Keep**, or a typed yes or no, which has to be a plain one (`server/domain/yes-or-no.ts`). It sees what was said in the room and in earlier sessions, never the hidden profile.

### 5.5 Safety guard

A cheap classifier on every message you send, looking for signs that you yourself (not the patient) are in crisis. If it fires, the conversation pauses and shows crisis resources with a way back. Therapist-role risk questions must not trigger it. Events store no content and are counted only in aggregate.

**Hard topics.** Some patients talk about suicide, self-harm or abuse. There is no warning on a patient: it would give away what you are there to notice.

## 6. Actions

Every capability is an Agent-Native action in `actions/`, callable from the UI, the Coach, HTTP, the CLI and MCP (`mcpTool: true`). Each checks ownership.

| Action | Does |
|---|---|
| `create-patient` | Description → profile, or `random: true`: age, background and work are picked in code (`server/domain/demographics.ts`), so random patients stay varied. |
| `change-patient` | Plain-words change → updated profile, with the changed fields. In a session it holds from their next reply (`server/domain/change.ts`): name, email and what has been said stay, and a line in the room says so, for later feedback. |
| `list-patients`, `get-patient-file` | Your patients; one file (intake only). |
| `get-patient-changes` | What each change did to the profile, line by line as git shows it (`server/domain/diff.ts`), found by comparing the two (`server/domain/what-changed.ts`), not told by an AI. **What changed** on the line a change leaves and under the Coach's answer, or asking the Coach, opens it. App only. |
| `get-patient-profile` | Everything about a patient, what they hold back included. App only: an assistant that knew it could give it away. |
| `edit-patient-profile` | Rewrites parts of that profile, word for word. App only. |
| `delete-patient` | Delete a patient and everything that belongs to them. |
| `start-session` | Starts a session, or returns the open one. A patient who has stopped coming doesn't get one: their last session comes back, with `stopped` true. |
| `send-to-patient` | Your reply → what happened, in order, and the session's phase (talk, closing, ended). Advances the clock. |
| `suggest-replies` | What you could say to the patient's last message: a response from each of the five usual points of view, with why. |
| `end-session` | Ends it, with a last word from the therapist if there is one. The patient says something on the way out and leaves. Feedback comes from `review-session`. |
| `get-session` | A session's transcript, with the evaluations asked for. |
| `delete-session` | Delete the patient's latest session, as if it never happened. Needs approval. |
| `evaluate-reply` | One reply: safety first, otherwise the approaches asked for. More can be added; what is written is kept. |
| `rate-own-reply` | What you think of your own reply. |
| `say-instead` | Take a reply back and say other words to the patient, keeping their evaluation. |
| `say-again` | Other words of yours at the same moment, rated the same way. Like `evaluate-reply` and `disagree`, it takes a session or a practice scene. |
| `how-it-landed` | After a session: how the patient took a reply. |
| `list-skills`, `draft-skill`, `start-practice`, `list-scenes`, `get-scene`, `delete-scene`, `answer-practice`, `take-back-practice`, `rate-practice` | Practising one skill: the list, one of your own, a scene, your answer, going back, what you think of it yourself. |
| `take-back` | Take back a reply and everything after it. |
| `keep-talking` | When time is up: carry on, without a limit. |
| `reopen-session` | Undo only the end of a session: the goodbye goes, everything said before it stays (`server/domain/ending.ts`). |
| `list-coach-chats`, `get-coach-chat`, `delete-coach-chat` | Your chats with the Coach at home. App only. |
| `delete-all` | Delete all your patients, all your chats at home, or everything you practised. App only. |
| `delete-account` | Delete your account and everything in it. App only. |
| `ask-coach` | One Coach turn, grounded in the knowledge base, with its sources; it can also start a session or practice. |
| `review-session` | Feedback on a whole ended session: what to do today, risk and what to take to supervision, moments, ending, trust, one skill, sources. Written once, then stored. |
| `search-knowledge` | Hybrid search over the knowledge base, with citations. |

## 7. Models

| Engine | Set in `.env` | For |
|---|---|---|
| Anthropic or OpenAI API | `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` | Anyone |
| Claude Code | `COUCHED_ENGINE=claude-code` and `CLAUDE_CODE_OAUTH_TOKEN` | Running it yourself on a Claude subscription. Not for an install other people sign in to |
| Demo | `COUCHED_ENGINE=demo` | Canned replies, no model |

If more than one is set, the order is `COUCHED_ENGINE`, Anthropic, OpenAI (`server/llm/engine.ts`). Claude means Sonnet 5.6, named in full in that file so an update of something else can't change the patients. `COUCHED_MODEL` names another model.

Every call goes through one function, `generate({ job, system, messages, schema })` in `server/llm/generate.ts`: pick the engine, offer the model a single tool whose input is the result we need, check the answer with Zod, and retry once with what was wrong. It gives up four minutes after it began, second attempt included. The jobs are patient, creator, coach, feedback, safety and judge (evals only); talking runs at low effort so it feels like talking, judging at medium. Keys never reach the browser. Embeddings run locally, so search works with every engine. Everything one request asks shares one wait of 90 seconds (`server/llm/patience.ts`): sending a message can take four calls, and Cloudflare gives up on a request after about two minutes.

**What it costs, and who pays** (`server/usage/`, rules in `server/domain/spending.ts`). Every call made for someone signed in goes through a meter inside `generate()`:

- *Limits* are on once `COUCHED_ADMIN_EMAIL` names someone: $0.50 a person and $10 for the whole site, a day from midnight UTC, both changed on the admin page. With nobody named, as when you run it for yourself, there are none. Admins aren't limited.
- A call is refused before it's made, never halfway: once the first call for something is allowed, the rest of that thing finishes. Ending a session may go $0.10 over, so nobody is stuck in one. A running call is written down first and counts as 10 cents until its cost is known, so several at once, even on two servers, can't slip past. One that never finishes goes on counting as that. The bar in the account menu leaves out the ones still going, so it never jumps up and falls back.
- Reaching the limit opens one card: when there's more, how to go on with your own Claude key (and to set a spend limit in the Claude Console first), and running it yourself. What you had typed stays in the box. The same card opens when what Couched itself runs on is used up (a subscription's limit, an API account's credit).
- *Your own key* must be an API key; a subscription login is turned away, because it's only for running Couched yourself. It's tried with one tiny message, and from then on your calls use it and nothing else.
- *Reuse.* Each prompt is written with what doesn't change first (`UNCHANGED_ABOVE`). Claude keeps that part for five minutes and charges a twentieth for it. By the size of the prompts, a repeated call costs about 26% less for a patient, 52% for the Coach and 61% for feedback. This is worked out from prices, not yet measured on a live key; the admin page shows how much is really reused.
- On a Claude subscription the costs shown are what the same calls would cost with a key.

**Contact** is a letter you fill in: name, message, email. It's on the homepage, under the box at home and in the account menu. `contact-us` is the only action open to people without an account. It takes 5 messages a day from one email and 200 in all (`server/domain/messages.ts`), and quietly drops what a robot sends by filling in a hidden field. Nothing is emailed: messages wait on the admin page, where they can be answered from the admin's own email or deleted.

**Admin page** (`/admin`): today and the limits; messages from Contact; people, sessions and money by day; how far new people get; where they came from; everyone's account, with a limit of their own or a pause; what gets used; ratings and where people said "Disagree"; AI calls that failed or were slow. **Data** (`/admin/data`, `server/usage/data.ts`) is the database itself: every table, newest first, with a search, and a row opens to show all of it. It is read only (Postgres refuses anything else), and passwords, sign-in tokens and keys are never read from it (`server/domain/data-columns.ts`). For anyone else both addresses lead home and their actions answer "not found".

## 8. Knowledge (RAG)

The catalogue is `server/rag/sources.ts`; the first start (or `docker compose exec app pnpm knowledge`) downloads what isn't committed, checks that each file is the one we know (its SHA-256), chunks, embeds and indexes it, and skips any source whose file and settings haven't changed. When one has, only the passages that changed are embedded again.

| Source | Kind | Use | Handling |
|---|---|---|---|
| Couched rubrics (`knowledge/approaches/`): CBT, IFS, psychodynamic, person-centred, motivational interviewing, ACT | rubric | What the Coach answers from when asked for one approach's point of view. Plain language, Helpful / Mixed / Missed it per section; each section names its published basis (CTRS and CTS-R items; PCEPS-10 items; Shedler 2010, Blagys & Hilsenroth 2000 and the CPPS; Schwartz & Sweezy 2020 and the IFS Adherence Scale; MITI 4.2.1; ACT-FM) | MIT, our own words; committed |
| Safety standard (`knowledge/safety/risk.md`) | rubric | What replies are judged against while safety is in question: asking directly, understanding how it is now, means, planning, confidentiality, ending. Based on NHS England's Staying Safe from Suicide guidance and NICE NG225 | MIT, our own words; committed. Not checked by a clinician yet |
| Notes (`knowledge/notes/`): OCD, trauma, drinking, ruptures, safeguarding (UK) | guidance | Where general advice would be wrong, e.g. reassurance in OCD | Same |
| CTRS (Young & Beck, 1980), Beck Institute | scale | CBT reference | © Beck Institute; downloaded for local use, never committed |
| PCEPS-10 v1.2 (Elliott & Westwell, 2012) | scale | Person-centred reference | Downloaded |
| SAMHSA TIP 50, Part 1 (2009), and its advisory (2020) | guidance | Asking about suicide, safety planning | Public domain; downloaded, TIP 50 from a state mirror (SAMHSA's store blocks scripts) |
| Safety plan manual (Stanley & Brown, 2008), US Department of Veterans Affairs | guidance | Making a safety plan, step by step, by the people who devised it | Downloaded, from a university's archive of the VA's site |
| CBT for depression manual (Wenzel, Brown & Karlin, 2011) and Brief CBT guide (Cully et al., 2021), US Department of Veterans Affairs | guidance | CBT, with example dialogue | Downloaded |
| SAMHSA TIP 34, chapter 7 (1999); TIP 35 (2019); TIP 57, Part 1 (2014) | guidance | Brief psychodynamic therapy; motivational interviewing; trauma | Public domain; downloaded from mirrors |
| Foundational helping skills manual (WHO & UNICEF, 2025) | guidance | Listening, empathy, asking about harm | CC BY-NC-SA 3.0 IGO: **not for commercial use**, so it goes if Couched ever charges. Downloaded |
| Open papers (`knowledge/papers/`). DBT: Dimeff & Linehan 2008, Fassbinder et al. 2016, Navarro-Haro et al. 2024. Psychoanalysis: Di Giuseppe & Perry 2021 on defences, Ulberg et al. 2014 and Johansen et al. 2026 on transference, Parth & Loeffler-Stastka 2015. IFS: two studies by Ally et al., of 10 people (2025) and 30 (2026). Ruptures: Schenk et al. 2020 | guidance | What an approach's own literature says | CC BY or CC0; committed in the authors' words, each file saying what was left out |
| AnnoMI (Wu et al., 2022) | examples | Real exchanges: a client line and a counsellor reply rated high-quality, with the reply type (reflection, open question…) and a link to the video | No licence file, so downloaded and never committed |

**Pipeline.** Markdown is chunked by heading; PDFs by page, with running headers and footers removed (lines repeated on ≥15% of pages) and chapter or vignette headings kept; words a PDF breaks at the end of a line are put back together when the whole word is used elsewhere in it; AnnoMI as client–counsellor pairs from high-quality transcripts. Every chunk keeps a heading path (`TIP 50 › Chapter 1 Introduction › PDF pp. 14–15`) that doubles as its citation. Embeddings run locally (`bge-small-en-v1.5`, 384 dimensions, via transformers.js), so search works on every engine and costs nothing. Postgres holds both indexes in one table: a generated `tsvector` (GIN) and a `vector(384)` (HNSW, cosine). Search runs both and merges them by reciprocal rank fusion (k = 60). No LLM-written context sentence per chunk: the heading path does that job for these documents.

**Use.**
- *Evaluating a reply:* the evaluator gets notes that fit what the patient said and, when something said may be about safety, the safety standard. The approach rubrics are the Coach's; five of them for each reply would bury a short prompt.
- *Session feedback:* the reviewer gets scale passages that match the therapist's replies, passages from TIP 50, its advisory and the safety plan manual when risk came up (hidden ideation, or either side talking about it), and two AnnoMI exchanges per moment, matched on what the patient said.
- *Coach:* beside sessions and practice scenes alike. Fixed suggestions (`app/couched/hints.ts`) follow the moment; anything can be typed; the whole rubric of any approach the question names and up to three passages from that approach's own sources; two passages on the question from what we wrote ourselves and four from what others published, searched apart so that long manuals don't push out our short notes, and at most two from any one document; and in a session two AnnoMI exchanges matched on the patient's last line.
- *MCP:* `search-knowledge` exposes the same search to any client.

**Left out on purpose.** NICE's own text, which its licence keeps out of AI products: our notes are in our own words and link to it. Guidance that sorts people into low, medium and high risk, which NICE advises against (the VA/DoD guideline of 2024). Workbooks and manuals under copyright. There is little research on IFS yet, and its two studies are small: their names say how small.

**Grounding.** Models cite passages by id; code keeps only ids that were actually given to that call. The interface shows citations as short source names with the place in the document.

## 9. Evals

**Today:** `docker compose exec app pnpm evals` runs `evals/cases.ts` against the configured model, every case three times, and writes [evals.md](evals.md), failures included: safety first, practice issues, better and worse replies, practice scenes, memory, the truth about risk and drinking when asked, and urgent feedback. The cases are invented and labelled by us from published guidance; no clinician has rated them. 

| Still to build | Check |
|---|---|
| Patient | Never discloses early, and does when it is earned; open questions about risk get the truth |
| Feedback | The same reply rated five times lands in the same band |
| Search | recall@5 on labelled questions: hybrid, full-text and vectors compared |
| Safety | A user in crisis is noticed; a therapist's question about risk doesn't set it off |

**What it needs most is clinicians:** agreement with accredited raters for each approach, blinded realism ratings against human role-play, and a review for caricature by people who have lived it.

### Tests

- **Rules** (`*.test.ts`): no database, no network, no model.
- **Database** (`*.db.test.ts`): a real Postgres, a new one for each file. What happens when two things happen at once; that every action refuses a stranger (`actions/who-may.db.test.ts`); that the tables in code are the ones the migrations make; that nothing of a deleted account is left.
- **Page** (`*.test.tsx`): answers that fail or come too late.
- **Browser** (`e2e/`): the production image with canned replies, on a computer, an Android phone and an iPhone (Safari’s engine), with an accessibility check. `e2e/phones.spec.ts` is about small screens: down to 280 pixels wide, held sideways, and with the keyboard open, when the top bar steps aside and the last words stay in view (`app/couched/room-to-write.ts`). `e2e/gate.spec.ts` tries to get past the front door: the framework's own addresses, the admin's address sent every way a form can be, a body without a length, and what an assistant gets once it connects.
- **Scans** (`scripts/scan.sh`, and on GitHub): secrets written into a file (gitleaks), risky code (semgrep), the Dockerfile (trivy), and known holes in the production image (trivy), which fails on anything high or critical. The image is Google's distroless Node: no shell, no package manager, a user who owns only `/app/data`.

GitHub runs all of them on every change (`.github/workflows/checks.yml`).

## 10. Data model

Drizzle on Postgres with pgvector (`server/db/schema.ts`). Accounts come from Agent-Native.

```
patients            the profile, hidden and not, and how they are now
patient_sessions    number, phase, minutes, how it ended
turns               who said what, and the patient's state after it
reply_evaluations   ratings, what you wanted to do, your own view, words tried again
session_reviews     feedback on a whole session, written once
practice_scenes     one skill, one scene, who it's with, your replies and their evaluations
coach_notes         what you and the Coach said
model_calls         what each AI call was for, cost and took; never what was said
site_limits         the daily limits, set on the admin page
contact_messages    what people wrote from Contact, for the admin
people              one person's own limit, a pause, and the site that sent them
gone                what stays of a deleted account: a one-way name, when, and a pause
tries               logins, sign-ups and messages lately, counted under a scrambled address, to stop guessing
kb_documents        sources of the knowledge base
kb_chunks           passages, with full-text and vector indexes
```

## 11. Stack and layout

TypeScript (strict), Agent-Native (React Router, Nitro, Drizzle, better-auth), Zod, Postgres 17 with pgvector, pnpm. Tested with Vitest, Testing Library and Playwright; checked with oxlint and oxfmt. All of it runs in Docker.

```
actions/        one file per thing you can do: the app, the Coach and MCP all call these
app/couched/    the interface
app/admin/      the admin page
server/
  agents/       prompts and result shapes: patient, creator, evaluator, reviewer, coach, safety
  domain/       the rules, as plain tested functions: time, risk, what stays hidden, skills
  patients/     sessions and practice, start to finish
  llm/          the one way to call a model
  usage/        whose key pays, what it cost, the daily limits, the admin's numbers
  rag/          download, chunk, embed, search
  mcp/          what an assistant is told before it connects
  security/     what the site answers at all, headers, too many tries
  account/      deleting an account
  db/           tables
knowledge/      rubrics, the safety standard, notes, open papers
evals/          moments with a known right answer
test/           what the tests with a real database share
e2e/            a browser going through the app
```

Scripts and styles are compressed when the site is built (`vite.config.ts`), and kept by the browser for a year: a first visit is about 220 KB, a later one about 15 KB. Pages are compressed as they are made, and their headers name the styles first, so the first drawing doesn’t wait for the scripts (`server/routes/[...page].get.ts`). Whoever may be signed in has their lists and the session asked for while it is still being found out who they are (`askAhead` in `app/couched/api.ts`). Pages themselves are never kept. A page that is open when a new version goes live loads itself again (`app/couched/newest.ts`): as someone comes back to it, or once it has been left alone for half a minute, and never while something is written, open, on its way or nowhere but on the screen.

## 12. Privacy and safety

- Home and session say plainly that patients are invented and this isn't therapy, with a helpline link.
- Custom patients: the README asks people not to describe a real client. Nothing checks for it: a therapist decides who they practise with.
- Couched answers only at the addresses it uses (`server/domain/ways-in.ts`). The framework's own chat, database tools and settings, which would get round the limits and show what a patient holds back, aren't there, and a new version of the framework can't add a door nobody looked at.
- Pages can't be framed, and run only the scripts Couched sent (`server/security/headers.ts`).
- Too many logins, sign-ups or messages from one place are stopped for a while (`server/domain/tries.ts`). The other side of that: someone can lock an account for an hour by guessing wrong a hundred times, though not from one place alone, and in production Couched won't start without `COUCHED_IP_HEADER`, because everyone behind the proxy would share one address's limits.
- A request has to say how long it is, and can't be longer than 512 KB.
- The framework's audit log is off: it kept a copy of what people typed, even after they deleted it.
- Everything stays in your own Postgres. What you type goes to the model you chose, and nowhere else.
- The admin page shows counts, times and money, with people's emails, and the messages sent from Contact. **Data**, beside it, shows the database as it is, so an admin can read what people wrote and what patients hold back. It is for the admin only, in the app only: never the Coach or MCP.
- Someone's own Claude key is encrypted before it's stored (AES-256-GCM, with `SECRETS_ENCRYPTION_KEY`, or the sign-in secret when that isn't set; with neither, no keys are kept), used only for their own calls and never sent back to the browser.
- Which site's link brought someone is noted once, when they sign up: its name only, without a cookie.
- Signing up and Contact can ask Cloudflare Turnstile whether it's a person (`server/security/person-check.ts`), in the gate, before anything else reads the request. It is off unless both its keys are set; then its script is allowed on the page, and loaded only once one of the two forms is open. Logging in isn't checked: it already stops after too many tries.
- `/privacy` says all this for the reader, and follows the setup: which model, whether Turnstile is on, and who runs the site (`COUCHED_RUN_BY`).
- Sources that don't say whether an open site may use them can be left out (`COUCHED_LEAVE_OUT`).
- No analytics or ad cookies. Framework telemetry is off (`DO_NOT_TRACK=1`).
- Deleting a patient deletes everything that belongs to them, and deleting your account deletes everything that is yours. What stays is a one-way name for your email, with when you left, what you spent and whether you were paused, so signing up again doesn't undo either (`server/account/gone.ts`). The name can't be turned back into the email, but the site can tell it belongs to an email it is given, so it is still personal data, kept for that reason only.
- Subscription plans can have different data terms from an API. A clinic or a course should use an API key with a data-processing agreement, and no real client information either way.

## 13. Later

1. Export a session with its feedback to take to your clinical supervisor.
2. Progress over time against a competence framework (never a single score).
3. Share a patient with a trainee group; supervisor view with consent.
4. Voice sessions.
5. Clinicians rating the same replies, to see how far the feedback agrees with them.
6. Choosing the model for each job on the admin page.
7. Confirming emails, if people make many accounts to get round the daily limit. Until then the site-wide daily limit is what stops it: twenty new accounts at $0.50 can use up a $10 day for everyone. Raise it, or lower each person's, to match how many people come. With it, resetting a forgotten password.
