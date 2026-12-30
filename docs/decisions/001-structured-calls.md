# 001: Model work is structured calls, not agent runs

Status: accepted, revised for the Coach.

## Context

Agent-Native's guidance is that actions stay deterministic and AI work goes through the app's agent chat, which orchestrates actions as tools. Couched has two kinds of AI work:

- **Conversation with a guide** (the Coach): open-ended, uses tools, benefits from the agent loop.
- **A patient turn**: one call answers as the patient, and a second notes how it went for them (trust, distress, ideation, what came out), which code accepts only within bounds. Each is one structured call with validation, not a tool-using agent.

Running the patient as a sub-agent would put who they are, secrets included, in a thread the therapist can open.

## Decision

Patient, creator, Coach and feedback calls go through one gateway, `server/llm/generate.ts`:

- The engine and model come from `.env` alone (`server/llm/engine.ts`), so nobody signed in can change what the site runs on.
- It offers the model a single `respond` tool whose input schema is the Zod result schema, validates the result, and retries once with the validation errors.
- Actions call domain services that use the gateway; the rules in `server/domain/` are plain functions with unit tests.
- Tests and evals pass a scripted engine (`server/llm/fake-engine.ts`); `COUCHED_ENGINE=demo` runs an offline engine with canned replies.

The Coach is a structured call too. It returns a reply and at most one action (create, start, change, delete, end the session); `sanitise` in `server/agents/coach.ts` drops any action the situation doesn't allow, and the page runs the action through the same actions MCP clients call. A delete still needs the therapist's confirmation in the thread. The Coach sees the patients list, the referral and what was said in the room, never what a patient hasn't said.

Revised because the Coach as an open agent chat made the chat box ambiguous: one box both described patients and asked questions, and the page had to guess. One structured call per message removes the guess, answers in two to four seconds, and keeps the patient's hidden state out of any thread the therapist can open. MCP clients (Claude Code, Claude Desktop) bring their own agent and call the actions directly.

## Consequences

- The rules are enforced in code and tested without a model.
- A model swap is a line in `.env`, not a code change.
- Model calls inside actions are an intentional exception to the framework's guidance, limited to these jobs: the patient, writing patients and scenes, the Coach, feedback and the safety check.
- Feedback is written once per session and stored in `session_reviews`, so it doesn't change when you look again.
