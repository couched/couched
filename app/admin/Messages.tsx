/** What people wrote in the contact form, unread first. Opening one marks it as read. */
import { useEffect, useState } from "react";

import { problem } from "../couched/api";
import { initialOf } from "../couched/names";
import { palette } from "../couched/session-view";
import { adminApi, type Message } from "./api";
import { ago } from "./chart";

export function Messages() {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(shown: number) {
    try {
      const found = await adminApi.messages(shown);
      setMessages((now) =>
        shown
          ? [
              ...(now ?? []),
              ...found.messages.filter(({ id }) => !now?.some((one) => one.id === id)),
            ]
          : found.messages,
      );
      setTotal(found.total);
      setUnread(found.unread);
      setError(null);
    } catch (err) {
      setError(problem(err));
    }
  }
  useEffect(() => void load(0), []);

  async function mark(message: Message, read: boolean) {
    if (message.read === read) return;
    const set = (to: boolean) => {
      setMessages(
        (now) => now && now.map((one) => (one.id === message.id ? { ...one, read: to } : one)),
      );
      setUnread((n) => Math.max(0, n + (to ? -1 : 1)));
    };
    set(read);
    try {
      await adminApi.markMessage(message.id, read);
    } catch (err) {
      set(!read);
      setError(problem(err));
    }
  }
  async function remove(message: Message) {
    try {
      await adminApi.deleteMessage(message.id);
      setMessages((now) => now && now.filter((one) => one.id !== message.id));
      setTotal((n) => n - 1);
      if (!message.read) setUnread((n) => Math.max(0, n - 1));
      setError(null);
    } catch (err) {
      setError(problem(err));
    }
  }

  return (
    <section className="messages" aria-labelledby="messages-title">
      <h2 id="messages-title">Messages{unread ? <small>{unread} new</small> : null}</h2>
      {error ? (
        <p className="row-error" role="alert">
          {error}
        </p>
      ) : null}
      {messages && !messages.length ? (
        <p className="nothing">
          None yet. They come from Contact, on the homepage and in the account menu.
        </p>
      ) : null}
      {messages?.length ? (
        <ul className="card">
          {messages.map((message) => (
            <li key={message.id} className={message.read ? "" : "unread"}>
              <button
                type="button"
                aria-expanded={open === message.id}
                onClick={() => {
                  setOpen(open === message.id ? null : message.id);
                  void mark(message, true);
                }}
              >
                <span
                  className={`avatar sm ${palette(message.name.trim().toLowerCase())}`}
                  aria-hidden="true"
                >
                  {initialOf(message.name)}
                </span>
                <b>
                  {message.name}
                  {message.read ? null : <span className="visually-hidden"> (new)</span>}
                </b>
                <span>{open === message.id ? message.email : message.text}</span>
                <time dateTime={message.at}>{ago(message.at)}</time>
              </button>
              {open === message.id ? (
                <Opened
                  message={message}
                  onUnread={() => {
                    setOpen(null);
                    void mark(message, false);
                  }}
                  onDelete={() => void remove(message)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {messages && messages.length < total ? (
        <button className="ghost" type="button" onClick={() => void load(messages.length)}>
          Show more of {total.toLocaleString("en")}
        </button>
      ) : null}
    </section>
  );
}

function Opened({
  message,
  onUnread,
  onDelete,
}: {
  message: Message;
  onUnread: () => void;
  onDelete: () => void;
}) {
  const [sure, setSure] = useState(false);
  const { email, text, account } = message;
  const quoted = `\n\n\n${text
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n")}`.slice(0, 1500);
  return (
    <div className="opened">
      <p>{text}</p>
      <p className="aside">
        {account === null
          ? "Sent without logging in."
          : account.toLowerCase() === email.toLowerCase()
            ? "Sent from their account."
            : `Sent from the account ${account}.`}
      </p>
      <div>
        {sure ? (
          <>
            <button className="small-btn danger" type="button" autoFocus onClick={onDelete}>
              Delete it
            </button>
            <button className="small-btn" type="button" onClick={() => setSure(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <a
              className="small-btn main"
              href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Your message to Couched")}&body=${encodeURIComponent(quoted)}`}
            >
              Reply by email
            </a>
            <button className="small-btn" type="button" onClick={onUnread}>
              Mark as new
            </button>
            <button className="small-btn" type="button" onClick={() => setSure(true)}>
              Delete
            </button>
          </>
        )}
      </div>
    </div>
  );
}
