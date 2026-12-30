import type { AdminNumbers, Person } from "../../server/usage/admin";
import type { TablePage, TableRow } from "../../server/usage/data";
import type { Message } from "../../server/usage/messages";
import { callAction } from "../couched/api";

export type { AdminNumbers, Message, Person, TablePage, TableRow };

export const adminApi = {
  numbers: (days: number) =>
    callAction<AdminNumbers>("get-admin-numbers", { days }, { method: "GET" }),
  people: (search: string, from: number) =>
    callAction<{ people: Person[]; total: number }>(
      "list-people",
      { search, from },
      { method: "GET" },
    ),
  tables: () => callAction<{ tables: TableRow[] }>("list-tables", {}, { method: "GET" }),
  table: (table: string, search: string, from: number) =>
    callAction<TablePage>("read-table", { table, search, from }, { method: "GET" }),
  setLimits: (limits: AdminNumbers["limits"]) =>
    callAction<AdminNumbers["limits"]>("set-limits", { ...limits }),
  setPerson: (email: string, limit: number | null, paused: boolean) =>
    callAction<{ limit: number | null; paused: boolean }>("set-person-limit", {
      email,
      limit,
      paused,
    }),
  messages: (shown: number) =>
    callAction<{ messages: Message[]; total: number; unread: number }>(
      "list-messages",
      { shown },
      { method: "GET" },
    ),
  markMessage: (id: string, read: boolean) =>
    callAction<{ read: boolean }>("mark-message", { id, read }),
  deleteMessage: (id: string) =>
    callAction<{ id: string }>("delete-message", { id }, { method: "DELETE", approved: true }),
};
