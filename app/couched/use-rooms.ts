/**
 * The two places you can be in besides the conversation at home: a session, or
 * practising one skill. Opening one shows it first and then moves the address,
 * so nothing waits for it. The other way round, a session's address is opened
 * by reading the session (`arrive`).
 */
import { useCallback, useState } from "react";
import { useNavigate } from "react-router";

import { pathTo } from "./address";
import { ActionError, api, problem, type SessionView } from "./api";
import { useLatest } from "./use-latest";
import type { Library } from "./use-library";

export type Room =
  | {
      kind: "session";
      session: SessionView;
      /** Only their latest can be taken back into. */ latest: boolean;
      /** Opened again, it is read again: they may not have come to the next one. */ n: number;
    }
  /** The skill suggested, if any, and the colours of whoever is in the scene. */
  | { kind: "practice"; skill: string | null; n: number; tint: string };

export function useRooms(library: Library, onTrouble: (words: string) => void) {
  const [room, setRoom] = useState<Room | null>(null);
  const [besideOpen, setBesideOpen] = useState(false);
  const navigate = useNavigate();
  /** One thing is opened at a time: whatever was asked for last. */
  const opening = useLatest();
  const { patients, scenes } = library;

  const go = useCallback((next: Room | null) => {
    setBesideOpen(false);
    setRoom(next);
  }, []);
  const show = useCallback(
    (session: SessionView, latest: boolean) => {
      go({ kind: "session", session, latest, n: Date.now() });
      void navigate(pathTo({ at: "session", id: session.id }));
    },
    [go, navigate],
  );

  /** Starts a session, or goes back into the one that is open. */
  async function enter(patientId: string): Promise<void> {
    const still = opening();
    try {
      const session = await api.startSession(patientId);
      if (still()) show(session, true);
      void patients.refresh();
    } catch (error) {
      if (still()) onTrouble(problem(error));
    }
  }
  /** Where they were left: their latest session, open or ended. Someone never met comes in for the first time. */
  async function visit({ id, sessions }: { id: string; sessions: number }): Promise<void> {
    if (!sessions) return enter(id);
    const still = opening();
    try {
      const last = (await api.patientFile(id)).sessions.at(-1);
      if (!still()) return;
      await (last ? openPast(last.id, true) : enter(id));
    } catch (error) {
      if (still()) onTrouble(problem(error));
    }
  }
  async function openPast(sessionId: string, latest: boolean): Promise<void> {
    const still = opening();
    try {
      const session = await api.getSession(sessionId);
      if (still()) show(session, latest);
    } catch (error) {
      if (still()) onTrouble(problem(error));
    }
  }
  /** The address says this session is open. */
  async function arrive(sessionId: string): Promise<void> {
    const still = opening();
    setRoom(null);
    try {
      const session = await api.getSession(sessionId);
      const latest =
        session.status === "open" ||
        (await api.patientFile(session.patientId)).sessions.every(
          (other) => other.number <= session.number,
        );
      if (still()) go({ kind: "session", session, latest, n: Date.now() });
    } catch (error) {
      if (!still()) return;
      void navigate(pathTo({ at: "home" }), { replace: true });
      onTrouble(
        error instanceof ActionError && error.code === "offline"
          ? problem(error)
          : "That session isn’t here any more.",
      );
    }
  }
  /** `arrived`: the address already says so. */
  function practise(skill: string | null, arrived = false): void {
    opening();
    go({ kind: "practice", skill, n: Date.now(), tint: "quiet" });
    if (!arrived) void navigate(pathTo({ at: "practice", id: null }));
  }
  const tintPractice = useCallback(
    (tint: string) => setRoom((now) => (now?.kind === "practice" ? { ...now, tint } : now)),
    [],
  );
  /** Back home. A running session stays open. */
  function close(): void {
    opening();
    if (room?.kind === "practice") void scenes.refresh();
    if (room?.kind === "session") void patients.refresh();
    go(null);
  }

  return {
    room,
    besideOpen,
    setBesideOpen,
    enter,
    visit,
    openPast,
    arrive,
    practise,
    tintPractice,
    close,
  };
}
