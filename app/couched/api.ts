import type { ProfileEdits } from "../../server/domain/profile-parts";
/**
 * The browser's calls: the patient actions, plus email and password auth.
 * Everything the page shows comes from these; nothing hidden reaches it.
 */
// Plain fetch, not the framework's client hooks: those pull in most of the
// framework's interface, and this page only needs its own actions.
// The shapes come from the server's own definitions, so the two can't drift
// apart. Types only: no server code reaches the browser.
import type {
  ChatSummary,
  CoachAnswer,
  CoachNote,
  DraftedSkill,
  Evaluation,
  Answered,
  Landed,
  OwnSkill,
  FullProfile,
  PatientChanges,
  PatientFile,
  PatientSummary,
  ReviewOut as Review,
  Scene,
  SceneFile,
  SceneSummary,
  SceneWith,
  SessionView,
  SkillList,
  Started,
  StepResult,
  Suggestions,
} from "../../server/patients/views";
import type { MyUse } from "../../server/usage/mine";
import { whereFrom } from "./where-from";

export type { ProfileEdits };
export type {
  Band,
  ChatSummary,
  CoachAnswer,
  CoachNote,
  DraftedSkill,
  Evaluation,
  Answered,
  Judged,
  Landed,
  OwnSkill,
  FullProfile,
  PatientChanges,
  PatientFile,
  PatientSummary,
  ReplyFeedback,
  ReviewOut as Review,
  Scene,
  SceneFile,
  SceneSummary,
  SceneWith,
  SessionView,
  Source,
  Suggestions,
} from "../../server/patients/views";

/** Error from an action, with the action's error code when it gave one. */
export class ActionError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** No more AI for now: today's share is used up, the site's is, or their own key stopped working. */
export type OutOfAi = "limit" | "site_limit" | "model_limit" | "own_key";
const OUT: readonly string[] = [
  "limit",
  "site_limit",
  "model_limit",
  "own_key",
] satisfies OutOfAi[];
export const isOutOfAi = (error: unknown): error is ActionError & { code: OutOfAi } =>
  error instanceof ActionError && OUT.includes(error.code ?? "");
/** Heard by the page, which opens the card. */
export const OUT_OF_AI = "couched:out-of-ai";
export function tellOutOfAi(error: ActionError & { code: OutOfAi }): void {
  window.dispatchEvent(
    new CustomEvent(OUT_OF_AI, { detail: { why: error.code, message: error.message } }),
  );
}

/** fetch, with a message people can use when the app can't be reached. */
let waiting = 0;
/** Is anything still being waited for? */
export const underWay = (): boolean => waiting > 0;

async function reach(path: string, init: RequestInit): Promise<Response> {
  waiting++;
  try {
    return await fetch(path, init);
  } catch {
    throw new ActionError("Couldn't connect. Try again.", "offline");
  } finally {
    waiting--;
  }
}

/** What Cloudflare gave this person, for the two forms a robot would fill in (server/security/person-check.ts). */
const asPerson = (token: string | null | undefined): Record<string, string> =>
  token ? { "x-person-check": token } : {};

const HEADERS = { "content-type": "application/json", "X-Agent-Native-Frontend": "1" };

/**
 * What the page is about to need, asked for while it's still finding out who is
 * there: on a slow connection that saves a wait for each. An answer is used
 * once, soon, and never after something was changed or someone logged in or out:
 * what was refused to a stranger isn't the answer for whoever they turn out to be.
 */
const asked = new Map<string, { at: number; answer: Promise<Response> }>();
const SOON = 10_000;

export function askAhead(sessionId: string | null): void {
  // The conversation first: it is what they came for, and a browser may only ask for a few at a time.
  const paths = sessionId
    ? [`get-session?${new URLSearchParams({ id: sessionId }).toString()}`]
    : [];
  paths.push("list-patients?", "list-coach-chats?", "list-scenes?", "get-use?");
  for (const path of paths) {
    const answer = reach(`/_agent-native/actions/${path}`, {
      method: "GET",
      credentials: "same-origin",
      headers: HEADERS,
    });
    answer.catch(() => undefined); // Whoever uses it hears about it.
    asked.set(`/_agent-native/actions/${path}`, { at: Date.now(), answer });
  }
}
function askedAhead(path: string): Promise<Response> | null {
  const early = asked.get(path);
  asked.delete(path);
  return early && Date.now() - early.at < SOON ? early.answer : null;
}

export async function callAction<T>(
  name: string,
  params: Record<string, unknown>,
  options: { method?: "GET" | "POST" | "DELETE"; approved?: boolean; person?: string | null } = {},
  retried = false,
): Promise<T> {
  const method = options.method ?? "POST";
  if (options.approved && !retried) await mintCapability();
  const query =
    method === "GET"
      ? `?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()}`
      : "";
  const path = `/_agent-native/actions/${name}${query}`;
  const early = method === "GET" ? askedAhead(path) : asked.clear();
  const response = await (early ??
    reach(path, {
      method,
      credentials: "same-origin",
      headers: { ...HEADERS, ...asPerson(options.person) },
      ...(method === "GET" ? {} : { body: JSON.stringify(params) }),
    }));
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    code?: string;
    errorCode?: string;
  };
  const code = data.code ?? data.errorCode;
  // Actions that need approval (deleting a patient) only run from the signed-in
  // app. The page proves it is that app by fetching a short-lived capability
  // cookie, then tries once more; the person has already confirmed in the thread.
  if (
    response.status === 403 &&
    code === "ui_capability_required" &&
    !retried &&
    (await mintCapability())
  ) {
    return callAction<T>(name, params, options, true);
  }
  if (!response.ok || (data && typeof data === "object" && "error" in data && data.error)) {
    const error = new ActionError(
      data.message ?? data.error ?? `Request failed (${response.status})`,
      code,
    );
    // Wherever it happens, the same card says what can be done about it.
    if (isOutOfAi(error) && name !== "save-own-key") tellOutOfAi(error);
    throw error;
  }
  return data as T;
}

async function mintCapability(): Promise<boolean> {
  const minted = await fetch("/_agent-native/ui-capability", {
    credentials: "same-origin",
    cache: "no-store",
  }).catch(() => null);
  return minted?.ok ?? false;
}

export type WhoIsHere = { email: string } | "nobody" | "unknown";

/** Who is signed in. "unknown" when the server couldn't be asked, which isn't the same as nobody. */
export async function whoIsHere(): Promise<WhoIsHere> {
  const response = await fetch("/_agent-native/auth/session", { credentials: "same-origin" }).catch(
    () => null,
  );
  if (response?.status === 401) return "nobody";
  if (!response?.ok) return "unknown";
  const data = (await response.json().catch(() => null)) as { email?: unknown } | null;
  if (!data) return "unknown";
  return typeof data.email === "string" && data.email ? { email: data.email } : "nobody";
}

/** What a message to the patient, or ending the session, led to. */
export type Step = StepResult;
export type Skill = SkillList["skills"][number];
export type Use = MyUse;
export type Moved = Landed["moved"];
/** Where a reply is: in a session, or in a practice scene. */
export type ReplyPlace = { sessionId: string } | { sceneId: string };

export const api = {
  contact: (
    letter: { name: string; email: string; text: string; website: string },
    person: string | null,
  ) => callAction<{ sent: boolean }>("contact-us", letter, { person }),
  listPatients: () =>
    callAction<{ patients: PatientSummary[] }>("list-patients", {}, { method: "GET" }),
  patientFile: (id: string) =>
    callAction<PatientFile>("get-patient-file", { id }, { method: "GET" }),
  profile: (id: string) =>
    callAction<FullProfile>("get-patient-profile", { id }, { method: "GET" }),
  editProfile: (id: string, edits: ProfileEdits) =>
    callAction<FullProfile>("edit-patient-profile", { id, edits }),
  createFromDescription: (description: string) =>
    callAction<PatientFile>("create-patient", { description }),
  createRandom: () => callAction<PatientFile>("create-patient", { random: true }),
  startSession: (patientId: string) => callAction<Started>("start-session", { patientId }),
  getSession: (id: string) => callAction<SessionView>("get-session", { id }, { method: "GET" }),
  send: (sessionId: string, text: string) =>
    callAction<Step>("send-to-patient", { sessionId, text }),
  endSession: (sessionId: string, words: string | null) =>
    callAction<Step>("end-session", { sessionId, ...(words ? { words } : {}) }),
  evaluate: (at: ReplyPlace, turnIdx: number, approach: string | null, aim: string | null) =>
    callAction<Evaluation>("evaluate-reply", {
      ...at,
      turnIdx,
      ...(approach ? { approaches: [approach] } : {}),
      aim,
    }),
  sayAgain: (at: ReplyPlace, turnIdx: number, text: string) =>
    callAction<Evaluation>("say-again", { ...at, turnIdx, text }),
  howItLanded: (sessionId: string, turnIdx: number) =>
    callAction<Landed>("how-it-landed", { sessionId, turnIdx }, { method: "GET" }),
  listSkills: () =>
    callAction<{ skills: Skill[]; own: OwnSkill[] }>("list-skills", {}, { method: "GET" }),
  draftSkill: (wish: string) => callAction<DraftedSkill>("draft-skill", { wish }),
  startPractice: (skill: string | OwnSkill | null, withWho: SceneWith) =>
    callAction<Scene>("start-practice", {
      ...(typeof skill === "string" || !skill ? { skill } : { own: skill }),
      ...withWho,
    }),
  answerPractice: (sceneId: string, text: string, insteadOf?: number) =>
    callAction<Answered>("answer-practice", {
      sceneId,
      text,
      ...(insteadOf === undefined ? {} : { insteadOf }),
    }),
  takeBackPractice: (sceneId: string, idx: number) =>
    callAction<{ text: string; scene: SceneFile }>("take-back-practice", { sceneId, idx }),
  listScenes: () => callAction<{ scenes: SceneSummary[] }>("list-scenes", {}, { method: "GET" }),
  deleteScene: (id: string) =>
    callAction<{ id: string }>("delete-scene", { id }, { method: "DELETE", approved: true }),
  getScene: (id: string) => callAction<SceneFile>("get-scene", { id }, { method: "GET" }),
  listChats: () => callAction<{ chats: ChatSummary[] }>("list-coach-chats", {}, { method: "GET" }),
  getChat: (id: string) =>
    callAction<{ notes: CoachNote[] }>("get-coach-chat", { id }, { method: "GET" }),
  deleteChat: (id: string) =>
    callAction<{ id: string }>("delete-coach-chat", { id }, { method: "DELETE", approved: true }),
  sayInstead: (sessionId: string, turnIdx: number, text: string) =>
    callAction<Step & { session: SessionView }>("say-instead", { sessionId, turnIdx, text }),
  keepTalking: (sessionId: string) => callAction<SessionView>("keep-talking", { sessionId }),
  reopen: (sessionId: string) =>
    callAction<{ text: string | null; session: SessionView }>("reopen-session", { sessionId }),
  takeBack: (sessionId: string, turnIdx: number) =>
    callAction<{ text: string; session: SessionView }>("take-back", { sessionId, turnIdx }),
  deleteSession: (id: string) =>
    callAction<{ id: string; patientName: string }>(
      "delete-session",
      { id },
      { method: "DELETE", approved: true },
    ),
  review: (sessionId: string) => callAction<Review>("review-session", { sessionId }),
  change: (id: string, change: string) =>
    callAction<PatientFile & { changed: string[]; changeId: string | null }>("change-patient", {
      id,
      change,
    }),
  changes: (id: string, changeId: string | null) =>
    callAction<PatientChanges>(
      "get-patient-changes",
      { id, ...(changeId ? { changeId } : {}) },
      { method: "GET" },
    ),
  remove: (id: string) =>
    callAction<{ id: string; name: string; message: string }>(
      "delete-patient",
      { id },
      { method: "DELETE", approved: true },
    ),
  disagree: (at: ReplyPlace, turnIdx: number, approach: string, disagree: boolean) =>
    callAction<{ disagreed: string[] }>("disagree", { ...at, turnIdx, approach, disagree }),
  deleteAll: (what: "patients" | "chats" | "practice") =>
    callAction<{ what: string }>("delete-all", { what }, { method: "DELETE", approved: true }),
  deleteAccount: (email: string) =>
    callAction<{ deleted: true }>("delete-account", { email }, { approved: true }),
  use: () => callAction<Use>("get-use", {}, { method: "GET" }),
  saveKey: (key: string) => callAction<Use>("save-own-key", { key }),
  removeKey: () => callAction<Use>("remove-own-key", {}),
  noteWhereFrom: (from: string) => callAction<{ noted: boolean }>("note-where-from", { from }),
  suggest: (sessionId: string) => callAction<Suggestions>("suggest-replies", { sessionId }),
  askCoach: (input: CoachRequest) => callAction<CoachAnswer>("ask-coach", { ...input }),
};

export interface CoachRequest {
  message: string;
  history: { role: "therapist" | "coach"; text: string }[];
  sessionId: string | null;
  sceneId?: string | null;
  /** The chat at home; null starts a new one. */
  chatId?: string | null;
  /** The whole reply the question is about. */
  about?: { text: string; tried: boolean; after: string | null; note: string | null } | null;
  awaitingDescription: boolean;
}

export class AuthError extends Error {}

async function post(path: string, body?: unknown, person: string | null = null): Promise<unknown> {
  asked.clear();
  const response = await reach(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...asPerson(person) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok || data.error) throw new AuthError(data.error ?? "That didn't work. Try again.");
  return data;
}

export async function signUp(
  email: string,
  password: string,
  person: string | null = null,
): Promise<void> {
  // Only the site's admin has one, from the server's log.
  const setup = new URLSearchParams(window.location.search).get("setup");
  await post(
    "/_agent-native/auth/register",
    { email, password, callbackURL: "/", ...(setup ? { setup } : {}) },
    person,
  );
  await post("/_agent-native/auth/login", { email, password });
  const from = whereFrom(window.location.search, document.referrer, window.location.hostname);
  if (from) void api.noteWhereFrom(from).catch(() => undefined);
}

export async function logIn(email: string, password: string): Promise<void> {
  await post("/_agent-native/auth/login", { email, password });
}

export async function logOut(): Promise<void> {
  await post("/_agent-native/auth/logout");
}

/** A short, readable message from a failed action. */
export function problem(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // Validation errors carry the raw request; say what to do instead.
  if (/too big|too_big|at most 2000/i.test(message))
    return "That's too long to send. Keep it under 2,000 characters.";
  if (isOutOfAi(error) && error.code !== "own_key")
    return error.code === "limit"
      ? "That’s today’s free AI used up. Nothing is lost."
      : error.code === "model_limit"
        ? "Couched is out of AI for now. Nothing is lost."
        : "Couched is out of AI for today. Nothing is lost.";
  if (/invalid action parameters/i.test(message))
    return "That couldn't be sent. Try again, or reload the page.";
  return message || "Something went wrong. Try again.";
}
