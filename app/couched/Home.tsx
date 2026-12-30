/**
 * Signed in: you and the Coach, who answers or does what you ask (create,
 * change, delete), with your patients and earlier chats beside it. Opening a
 * session or practice swaps both for that room.
 *
 * The address follows (address.ts). Back, Forward, Reload and pasted links are
 * read from it; what this page opened itself is already showing by then.
 */
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { jobInSentence } from "../../server/domain/job-title";
import { yesOrNo } from "../../server/domain/yes-or-no";
import { AccountMenu } from "./AccountMenu";
import { addressOf, pathTo, skillIn } from "./address";
import {
  ActionError,
  api,
  type CoachAnswer,
  OUT_OF_AI,
  type PatientFile,
  type PatientSummary,
  problem,
  type Use,
} from "./api";
import { Busy } from "./busy";
import { CoachText, Failed, Sources } from "./CoachWords";
import { DeleteAccount } from "./DeleteAccount";
import { HomeChat, type Question } from "./HomeChat";
import type { Looking } from "./HomePanel";
import { HomeShelves } from "./HomeShelves";
import { Icons } from "./Icons";
import { Mail, StartButton } from "./Mail";
import { firstName } from "./names";
import { CustomRow, PractiseRow, RandomRow, Roster } from "./NewPatientRows";
import { type CardFor, OutOfAiCard } from "./OutOfAi";
import { PracticeRoom } from "./PracticeRoom";
import { useRoomToWrite } from "./room-to-write";
import { palette } from "./session-view";
import { SessionRoom } from "./SessionRoom";
import type { NewItem } from "./Thread";
import { TopBar } from "./TopBar";
import { useLibrary } from "./use-library";
import { useRooms } from "./use-rooms";
import { useThread } from "./use-thread";
import { WhatChanged } from "./WhatChanged";

type Act =
  | { kind: "describe" }
  | { kind: "random" }
  | { kind: "ask"; text: string }
  | { kind: "practise"; skill: string | null }
  | { kind: "enter"; id: string };

const DESCRIBE =
  "Describe them: age, what brings them, how they come across, what they might be holding back. A sentence or two is enough.";

export function Home({ email, onContact }: { email: string; onContact: () => void }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const address = addressOf(pathname);
  useRoomToWrite();

  /** Every button goes through here, so one in an old message still sees the page as it is now. */
  const runner = useRef<(what: Act) => void>(() => undefined);
  const act = useCallback((what: Act) => runner.current(what), []);
  const whoNext = (): NewItem[] => [
    {
      kind: "coach",
      body: (
        <>
          <p>Who would you like to practise with?</p>
          <Roster>
            <CustomRow onClick={() => act({ kind: "describe" })} />
            <RandomRow onClick={() => act({ kind: "random" })} />
            <PractiseRow onClick={() => act({ kind: "practise", skill: null })} />
          </Roster>
        </>
      ),
    },
  ];

  const library = useLibrary();
  const { patients, chats, scenes } = library;
  const thread = useThread(() => (address.at === "chat" ? [] : whoNext()));
  const { items, busy, setBusy, talk, add, replace, drop, remember, here, coach, working } = thread;
  const rooms = useRooms(library, (words) => {
    leave();
    coach(<p>{words}</p>);
  });
  const { room } = rooms;

  /** The Coach asked for a description, and the next message is one. */
  const [describing, setDescribing] = useState(false);
  /** Who was made or changed last, by first name. */
  const [justMade, setJustMade] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  /** The chat on screen, once something in it has been kept. */
  const [chat, setChat] = useState<string | null>(null);
  const chatOn = useRef<string | null>(null);
  const [looking, setLooking] = useState<Looking | null>(null);
  /** Someone is being written, or has just been: the page is lit by them. */
  const [light, setLight] = useState<string | null>(null);
  /** How much AI they've used today; and the card about running out, or about their own key. */
  const [use, setUse] = useState<Use | null>(null);
  const [card, setCard] = useState<CardFor | null>(null);
  const [leaving, setLeaving] = useState(false);
  /** Whose changes are being looked at. */
  const [changesOf, setChangesOf] = useState<{
    id: string;
    first: string;
    changeId: string | null;
  } | null>(null);
  const jump = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const readAll = useEffectEvent(() => {
    void patients.refresh();
    void chats.refresh();
    void scenes.refresh();
  });
  useEffect(() => readAll(), []);
  useEffect(() => {
    const onOut = (event: Event) => {
      void api.use().then(setUse, () => undefined);
      setCard((event as CustomEvent<CardFor>).detail);
    };
    window.addEventListener(OUT_OF_AI, onOut);
    return () => window.removeEventListener(OUT_OF_AI, onOut);
  }, []);

  // ---------- Which conversation ----------
  function keepAs(id: string | null) {
    chatOn.current = id;
    setChat(id);
  }
  /** What the last message was waiting for no longer matters. */
  function settle() {
    setDescribing(false);
    setQuestion(null);
  }
  /** What is on screen goes, and another conversation comes. */
  function turnTo(id: string | null, ...next: Parameters<typeof thread.open>) {
    thread.open(...next);
    keepAs(id);
    settle();
    setLight(null);
  }
  /** From anywhere: the logo and Home do this too. */
  function newChat() {
    setLooking(null);
    turnTo(null, whoNext());
    rooms.close();
    void navigate(pathTo({ at: "home" }));
    // On a phone that would open the keyboard.
    if (window.matchMedia("(hover: hover)").matches)
      requestAnimationFrame(() => box.current?.focus());
  }
  /** A chat opened from its address. */
  async function arriveChat(id: string) {
    thread.moveOn();
    const isHere = here();
    setBusy(true);
    try {
      const { notes } = await api.getChat(id);
      if (!isHere()) return;
      jump.current = true;
      turnTo(
        id,
        notes.flatMap((note): NewItem[] => [
          { kind: "me", text: note.question },
          {
            kind: "coach",
            body: (
              <>
                <CoachText text={note.answer} />
                <Sources sources={note.sources} />
              </>
            ),
          },
        ]),
        notes.flatMap((note) => [
          { role: "therapist" as const, text: note.question },
          { role: "coach" as const, text: note.answer },
        ]),
      );
    } catch (error) {
      if (!isHere()) return;
      turnTo(null, whoNext());
      void navigate(pathTo({ at: "home" }), { replace: true });
      coach(
        <p>
          {error instanceof ActionError && error.code === "offline"
            ? problem(error)
            : "That chat isn’t here any more."}
        </p>,
      );
      void chats.refresh();
    }
  }
  function chatDeleted(id: string) {
    chats.without(id);
    if (id === chat) startOver();
  }
  /** The chat on screen is gone. */
  function startOver() {
    turnTo(null, whoNext());
    void navigate(pathTo({ at: "home" }), { replace: true });
  }
  function chatsCleared() {
    chats.clear();
    if (chat) startOver();
  }
  function patientsCleared() {
    patients.clear();
    remember("coach", "(Deleted all patients.)");
    setLight(null);
    setQuestion(null);
    thread.dropTagged();
  }
  /** Home, to the conversation as it was left. */
  function leave() {
    const id = chatOn.current;
    void navigate(pathTo(id ? { at: "chat", id } : { at: "home" }));
    setLight(null);
    rooms.close();
  }

  const follow = useEffectEvent(() => {
    if (address.at === "session") {
      if (room?.kind !== "session" || room.session.id !== address.id) void rooms.arrive(address.id);
    } else if (address.at === "practice") {
      if (room?.kind !== "practice") rooms.practise(skillIn(search), true);
    } else {
      if (room) rooms.close();
      if (address.at === "chat") {
        if (chatOn.current !== address.id) void arriveChat(address.id);
      } else if (chatOn.current) turnTo(null, whoNext());
    }
  });
  useEffect(() => follow(), [pathname]); // Only when the address itself changed.

  // ---------- Patients ----------
  const mail = (file: PatientFile, changed?: string[]) => (
    <div className={palette(file.id)}>
      <Mail
        name={file.intake.name}
        meta={`${file.intake.age}, ${jobInSentence(file.intake.occupation)}`}
        email={file.intake.email}
        {...(changed ? { changed } : {})}
      >
        <StartButton onClick={() => act({ kind: "enter", id: file.id })} />
      </Mail>
    </div>
  );
  async function create(doing: string, job: () => Promise<PatientFile>) {
    settle();
    setLight("making");
    const isHere = here();
    const file = await working({
      doing,
      job,
      tag: "new",
      done: (made) => (
        <>
          <p>{firstName(made.intake.name)} got in touch.</p>
          {mail(made)}
          <p>
            Not quite right? You can change anything: tell me, now or during the session, or edit it
            in <b>Full profile</b> there.
          </p>
        </>
      ),
      onDone: ({ id, intake }) => {
        remember(
          "coach",
          `(Created ${intake.name}, ${intake.age}, ${intake.occupation}. Their email: ${intake.email})`,
        );
        setLight(palette(id));
        setJustMade(firstName(intake.name));
      },
      onRetry: () => void create(doing, job),
    });
    if (!file && isHere()) setLight(null);
    void patients.refresh(); // Also when another chat is open by now: they were still made.
  }
  const createRandom = () => create("Creating a random patient", () => api.createRandom());
  const describe = () => {
    coach(<p>{DESCRIBE}</p>, DESCRIBE);
    setDescribing(true);
    setQuestion(null);
    box.current?.focus();
  };
  async function changePatient(id: string, change: string) {
    settle();
    await working({
      doing: "Changing your patient…",
      job: () => api.change(id, change),
      tag: "file",
      done: (file) => {
        const first = firstName(file.intake.name);
        const told = file.changed.length ? (
          <>
            <p>Changed {first}.</p>
            {mail(file, file.changed)}
          </>
        ) : (
          <p>Changed {first}. You&rsquo;ll notice in the room.</p>
        );
        return (
          <>
            {told}
            <p>
              <button
                className="small-btn"
                type="button"
                onClick={() => setChangesOf({ id, first, changeId: file.changeId })}
              >
                What changed
              </button>
            </p>
          </>
        );
      },
      onDone: ({ intake }) => {
        remember("coach", `(Changed ${intake.name}: ${change})`);
        setJustMade(firstName(intake.name));
      },
    });
    void patients.refresh();
  }
  async function confirmDelete(id: string) {
    const isHere = here();
    const them = (list: PatientSummary[]) => list.find((candidate) => candidate.id === id);
    let patient = them(patients.items ?? []);
    try {
      // Someone made a moment ago may not be in the list on screen yet.
      patient ??= them((await api.listPatients()).patients);
    } catch (error) {
      if (isHere()) coach(<Failed error={error} />);
      return;
    }
    if (!isHere()) return;
    if (!patient) return void coach(<p>They aren&rsquo;t in your list any more.</p>);
    const first = firstName(patient.name);
    const asks = `Delete ${patient.name}? Their sessions and feedback go too. This can't be undone.`;
    coach(<p>{asks}</p>, asks);
    setQuestion({
      about: patient.name,
      yes: {
        label: `Delete ${first}`,
        run: () =>
          void working({
            doing: `Deleting ${first}…`,
            job: () => api.remove(id),
            done: () => <p>Deleted {patient.name}.</p>,
            onDone: () => forget(patient),
          }),
      },
      no: { label: "Keep", run: () => coach(<p>Kept {first}.</p>, `(Kept ${patient.name}.)`) },
    });
  }
  /** A deleted patient's card would still offer to start a session. */
  function forget(patient: { name: string }) {
    remember("coach", `(Deleted ${patient.name}.)`);
    setLight(null);
    thread.dropTagged();
    void patients.refresh();
  }
  async function enter(id: string) {
    const isHere = here();
    setBusy(true);
    await rooms.enter(id);
    if (isHere()) setBusy(false);
    settle();
  }

  /** A yes or no to the question on screen is acted on here: the Coach would only ask it again. */
  function answered(text: string): boolean {
    const answer = question && yesOrNo(text, question.about);
    if (!answer) return false;
    remember("therapist", text);
    settle();
    question[answer].run();
    return true;
  }

  // ---------- Asking the Coach ----------
  async function ask(message: string) {
    const history = talk.current.slice(-30);
    remember("therapist", message);
    settle();
    const id = add({ kind: "coach", work: "Thinking…" });
    const isHere = here();
    setBusy(true);
    let answer: CoachAnswer;
    try {
      answer = await api.askCoach({
        message,
        history,
        sessionId: null,
        chatId: chatOn.current,
        awaitingDescription: describing,
      });
      if (!isHere()) return void chats.refresh(); // It's kept with its own chat.
    } catch (error) {
      if (!isHere()) return;
      talk.current.pop();
      const retry = () => {
        drop(id);
        void ask(message);
      };
      replace(id, { kind: "coach", body: <Failed error={error} onRetry={retry} /> });
      return;
    } finally {
      if (isHere()) setBusy(false);
    }
    if (answer.chatId) {
      keepAs(answer.chatId);
      if (addressOf(window.location.pathname).at === "home")
        void navigate(pathTo({ at: "chat", id: answer.chatId }), { replace: true });
      void chats.refresh();
    }
    const reply = answer.reply.trim();
    if (reply) {
      replace(id, {
        kind: "coach",
        body: (
          <>
            <CoachText text={reply} />
            <Sources sources={answer.sources} />
          </>
        ),
      });
      remember("coach", reply);
    } else if (answer.action === "none") {
      replace(id, {
        kind: "coach",
        body: <p>Ask me anything, or describe a patient you&rsquo;d like to practise with.</p>,
      });
    } else drop(id);
    carryOut(answer);
  }
  /** The Coach picked something to do; the page does it through the same actions MCP clients use. */
  function carryOut({ action, description, patientId, change, skill, reply }: CoachAnswer) {
    switch (action) {
      case "create_from_description":
        if (description)
          void create("Creating your patient", () => api.createFromDescription(description));
        return;
      case "create_random":
        return void createRandom();
      case "show_patients":
      case "show_history":
        if (!reply.trim())
          coach(
            <p>
              {action === "show_history"
                ? "Click a patient to open their latest session. The ones before it are under ⋯ at the top."
                : "Your patients are listed beside this."}
            </p>,
          );
        return rooms.setBesideOpen(true);
      case "practise_skill":
        return rooms.practise(skill);
      case "start_session":
        if (patientId) void enter(patientId);
        return;
      case "change_patient":
        if (patientId && change) void changePatient(patientId, change);
        return;
      case "show_changes": {
        const patient = patients.items?.find(({ id }) => id === patientId);
        if (patient)
          setChangesOf({ id: patient.id, first: firstName(patient.name), changeId: null });
        return;
      }
      case "delete_patient":
        if (patientId) void confirmDelete(patientId);
        return;
      case "end_session":
      case "none":
    }
  }
  const outside = (answer: CoachAnswer) => {
    leave();
    carryOut(answer);
  };

  runner.current = (what) => {
    if (busy) return;
    switch (what.kind) {
      case "describe":
        return describe();
      case "random":
        return void createRandom();
      case "practise":
        settle();
        setLight(null);
        return rooms.practise(what.skill);
      case "enter":
        return void enter(what.id);
      case "ask":
        add({ kind: "me", text: what.text });
        return answered(what.text) || void ask(what.text);
    }
  };

  const last = items.at(-1);
  /** A patient just made or changed is the last thing in the chat. */
  const madeLast = last?.kind === "coach" && !!last.tag && !!last.body;
  const settled = patients.items?.find((patient) => !patient.openSessionId);
  const opening = address.at === "session" && room?.kind !== "session";
  const away = room !== null || opening;
  // Only people bring colour: in a room it's the patient's.
  const tint =
    room?.kind === "session"
      ? palette(room.session.patientId)
      : room?.kind === "practice"
        ? room.tint
        : light
          ? `lit ${light}`
          : "quiet";
  return (
    <div className={`page ${tint} authed${away ? " in-room" : ""}`}>
      <div className="glow" aria-hidden="true" />
      <Icons />
      <TopBar onLogo={newChat} onLeave={away || address.at === "chat" ? newChat : null}>
        {away ? null : (
          <button
            className="me beside-open"
            type="button"
            aria-label="Your patients, chats and practice"
            onClick={() => rooms.setBesideOpen(true)}
          >
            <svg aria-hidden="true">
              <use href="#i-list" />
            </svg>
          </button>
        )}
        <AccountMenu
          email={email}
          use={use}
          onUse={setUse}
          onKey={() => setCard({ why: "key", message: "" })}
          onContact={onContact}
          onDelete={() => setLeaving(true)}
        />
      </TopBar>
      <main className="stage">
        {room?.kind === "session" ? (
          <SessionRoom
            key={`${room.session.id}-${room.n}`}
            opened={room.session}
            latest={room.latest}
            coachOpen={rooms.besideOpen}
            onCoachOpen={rooms.setBesideOpen}
            onNext={() => enter(room.session.patientId)}
            onPractise={(skill) => act({ kind: "practise", skill })}
            onChanged={() => void patients.refresh()}
            onOther={(id, latest) => void rooms.openPast(id, latest)}
            onDeleted={(what) => {
              const { patientName, number } = room.session;
              leave();
              if (what === "patient") {
                coach(<p>Deleted {patientName}.</p>);
                forget({ name: patientName });
              } else
                coach(
                  <p>
                    Deleted session {number} with {firstName(patientName)}.
                  </p>,
                );
            }}
            onCoachAction={outside}
          />
        ) : room?.kind === "practice" ? (
          <PracticeRoom
            key={room.n}
            suggested={room.skill}
            sceneId={address.at === "practice" ? address.id : null}
            patients={patients.items ?? []}
            coachOpen={rooms.besideOpen}
            onCoachOpen={rooms.setBesideOpen}
            onTint={rooms.tintPractice}
            onScene={(id) => void navigate(pathTo({ at: "practice", id }))}
            onCoachAction={outside}
          />
        ) : opening ? (
          <section className="panel-chat" aria-label="Session">
            <div className="scroll">
              <p className="room-note">
                <span className="shim">Opening the session…</span>
              </p>
            </div>
          </section>
        ) : (
          <>
            <Busy.Provider value={busy}>
              <HomeChat
                items={items}
                busy={busy}
                describing={describing}
                made={madeLast ? justMade : null}
                question={question}
                onChosen={() => setQuestion(null)}
                about={{
                  patient: settled ? firstName(settled.name) : null,
                  practised: !!patients.items?.some((patient) => patient.sessions > 0),
                }}
                jump={jump}
                box={box}
                onSend={(text) => act({ kind: "ask", text })}
                onNew={newChat}
                onContact={onContact}
              />
            </Busy.Provider>
            <HomeShelves
              library={library}
              chat={chat}
              busy={busy}
              open={rooms.besideOpen}
              onClose={() => rooms.setBesideOpen(false)}
              onNewPatient={() => {
                rooms.setBesideOpen(false);
                act({ kind: "describe" });
              }}
              onNewChat={newChat}
              onPractise={() => act({ kind: "practise", skill: null })}
              onPatient={(patient) => void rooms.visit(patient)}
              onChat={(id) => {
                rooms.setBesideOpen(false);
                if (id !== chat) void navigate(pathTo({ at: "chat", id }));
              }}
              onScene={(id) => void navigate(pathTo({ at: "practice", id }))}
              onChatDeleted={chatDeleted}
              onPatientsCleared={patientsCleared}
              onChatsCleared={chatsCleared}
              looking={looking}
              onLook={setLooking}
            />
          </>
        )}
        {rooms.besideOpen ? (
          <button
            className="beside-shade"
            data-shade=""
            type="button"
            aria-label="Close"
            onClick={() => rooms.setBesideOpen(false)}
          />
        ) : null}
      </main>
      {card ? (
        <OutOfAiCard card={card} use={use} onUse={setUse} onClose={() => setCard(null)} />
      ) : null}
      {changesOf ? (
        <WhatChanged
          patientId={changesOf.id}
          first={changesOf.first}
          changeId={changesOf.changeId}
          onClose={() => setChangesOf(null)}
        />
      ) : null}
      {leaving ? <DeleteAccount email={email} onClose={() => setLeaving(false)} /> : null}
    </div>
  );
}
