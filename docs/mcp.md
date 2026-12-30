# Couched over MCP

Everything you can do in the app you can do by talking to an assistant: create a patient, hold the session, have a reply evaluated, practise one skill. It is the same account and the same data, so a session started in a terminal can be finished in the browser.

## Connect

Couched has to be running. Its MCP address is `http://localhost:4280/mcp`.

**Claude Code**

```bash
claude mcp add --transport http couched http://localhost:4280/mcp
```

Open Claude Code, type `/mcp`, pick `couched` and choose **Authenticate**. Your browser opens; log in with your Couched account and press **Authorize**.

**Codex**

```bash
codex mcp add couched --url http://localhost:4280/mcp
codex mcp login couched
```

**Claude Desktop, claude.ai and ChatGPT** connect from the internet, so they can't reach an address on your own computer. They work once Couched runs on a public HTTPS address: add that address with `/mcp` at the end as a custom connector.

Tested with Claude Code. The others use the same standard sign-in (OAuth) but haven't been tried yet.

## Try it

> I want to practise on a new patient: a paramedic in his forties who can't sleep since a bad call and jokes about everything.

> Evaluate that one. I think it was helpful. Gestalt view.

> Go back and say this instead: …

> End the session, then give me feedback on all of it.

> End it, and say: "I'm sorry about before. I'd like to start there next week."

> Give me something to practise. Surprise me.

Once a session starts, what you type goes to the patient word for word, typos included. To speak to the assistant instead, say so: "coach, what am I missing?", "end the session".

## What the assistant can and can't do

It carries words back and forth. It is told not to comment, coach or suggest lines during a session unless you ask ([`server/mcp/guidance.ts`](../server/mcp/guidance.ts)). Couched's own model plays the patient and writes the evaluations, so they are the same whichever assistant you use.

It never gets what a patient is holding back; the full profile opens only in the app. Deleting a patient or a session asks for your approval first.

| To | Tools |
|---|---|
| Meet patients | `list-patients` `create-patient` `get-patient-file` `change-patient` `delete-patient` |
| Hold a session | `start-session` `send-to-patient` `suggest-replies` `keep-talking` `end-session` `reopen-session` `get-session` `delete-session` |
| Work on a reply | `evaluate-reply` `disagree` `rate-own-reply` `say-again` `say-instead` `take-back` `how-it-landed` |
| Look at the whole | `review-session` `search-knowledge` |
| See your use of AI today | `get-use` |
| Practise one skill | `list-skills` `draft-skill` `start-practice` `answer-practice` `take-back-practice` `rate-practice` `get-scene`; `evaluate-reply` `say-again` `disagree` work there too |

## Disconnect

```bash
claude mcp remove couched
```
