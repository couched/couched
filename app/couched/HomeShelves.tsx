/** Beside the conversation at home: the three lists, and what each of their rows does. */
import { api, type PatientSummary } from "./api";
import { HomePanel, type Looking, Shelf } from "./HomePanel";
import { KeptRow } from "./KeptRow";
import { PatientRow } from "./PatientRow";
import { matches } from "./search";
import type { Library } from "./use-library";

interface Props {
  library: Library;
  /** The chat on screen. */
  chat: string | null;
  busy: boolean;
  open: boolean;
  onClose: () => void;
  onNewPatient: () => void;
  onNewChat: () => void;
  onPractise: () => void;
  onPatient: (patient: PatientSummary) => void;
  onChat: (id: string) => void;
  onScene: (id: string) => void;
  onChatDeleted: (id: string) => void;
  /** Every one of them is gone. */
  onPatientsCleared: () => void;
  onChatsCleared: () => void;
  /** The list being looked through, if any. Kept by the page, so it's still there on the way back from what was opened. */
  looking: Looking | null;
  onLook: (looking: Looking | null) => void;
}

export function HomeShelves({
  library,
  chat,
  busy,
  open,
  onClose,
  onNewPatient,
  onNewChat,
  onPractise,
  onPatient,
  onChat,
  onScene,
  onChatDeleted,
  onPatientsCleared,
  onChatsCleared,
  looking,
  onLook,
}: Props) {
  const { patients, chats, scenes } = library;
  const shelf = { looking, onLook };
  return (
    <HomePanel all={looking !== null} open={open} onClose={onClose}>
      <Shelf
        {...shelf}
        name="Patients"
        by="name, work or problem"
        finds={(patient, query) => matches(query, patient.name, patient.oneLine, patient.cameAbout)}
        items={patients.items}
        failed={patients.failed}
        onRetry={() => void patients.refresh()}
        none="No one yet. Create a patient and they’ll be here."
        add={{ label: "Create a patient", run: onNewPatient }}
        clearing={{
          things: "patients",
          also: "Their sessions and feedback go too.",
          busy,
          run: () => api.deleteAll("patients"),
          onDone: onPatientsCleared,
        }}
      >
        {(patient, query) => (
          <PatientRow
            key={patient.id}
            patient={patient}
            query={query}
            busy={busy}
            onOpen={onPatient}
          />
        )}
      </Shelf>
      <Shelf
        {...shelf}
        name="Chats"
        by="first question"
        finds={({ title }, query) => matches(query, title)}
        items={chats.items}
        failed={chats.failed}
        onRetry={() => void chats.refresh()}
        none="What you ask the Coach here is kept."
        add={{ label: "New chat", run: onNewChat }}
        clearing={{
          things: "chats",
          also: "The Coach forgets them too.",
          busy,
          run: () => api.deleteAll("chats"),
          onDone: onChatsCleared,
        }}
      >
        {({ id, title, at }) => (
          <KeptRow
            key={id}
            id={id}
            title={title}
            at={at}
            open={id === chat}
            busy={busy}
            sure="Delete this chat? The Coach forgets it too."
            onOpen={onChat}
            remove={api.deleteChat}
            onDeleted={onChatDeleted}
          />
        )}
      </Shelf>
      <Shelf
        {...shelf}
        name="Practice"
        by="skill or person"
        finds={({ skill, name, who }, query) => matches(query, skill ?? "Any skill", name, who)}
        items={scenes.items}
        failed={scenes.failed}
        onRetry={() => void scenes.refresh()}
        none="Skills you practise are kept here."
        add={{ label: "Practise a skill", run: onPractise }}
        clearing={{
          things: "practices",
          also: "What you said in them goes too.",
          busy,
          run: () => api.deleteAll("practice"),
          onDone: scenes.clear,
        }}
      >
        {({ id, skill, name, who, at }) => (
          <KeptRow
            key={id}
            id={id}
            title={skill ?? "Any skill"}
            about={`${name}, ${who}`}
            at={at}
            open={false}
            busy={busy}
            sure="Delete this practice, with what you said in it?"
            onOpen={onScene}
            remove={api.deleteScene}
            onDeleted={scenes.without}
          />
        )}
      </Shelf>
    </HomePanel>
  );
}
