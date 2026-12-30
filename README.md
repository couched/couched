# Couched

**Practise therapy on AI patients.** Describe someone, or get a random patient, and talk to them, session after session. They remember.

![A session in Couched: the patient on the left, the Coach beside it](docs/media/couched.png)

Try it at [couched.ai](https://couched.ai), or run it yourself. The patient’s words above are the real thing.

To couch something is to say it without quite saying it. Patients here do that too, until the conversation makes room for the rest.

- **Evaluate any reply** from five points of view at once: CBT, DBT, person-centred, psychodynamic and general. Each gives a score, an assessment and an alternative response. Add IFS, motivational interviewing, ACT or any other you name. Then say it again, in your own words.
- **Safety comes first.** While someone's safety is in question, a reply is judged on that alone, whatever the approach.
- **Ask the Coach** anything, next to the session. The patient never hears. Stuck? **What could I say?** gives a line from each point of view, to use, change or ignore.
- **Practise one skill** in short scenes, including skills you describe yourself.
- **Use it from Claude Code** or another assistant, over [MCP](docs/mcp.md).

Nothing is judged until you ask.

## Run it

You need [Docker](https://docs.docker.com/get-docker/), and one of: an Anthropic or OpenAI API key, or a Claude subscription.

```bash
git clone https://github.com/couched/couched.git
cd couched
cp .env.example .env     # then put your key in it
docker compose up
```

Open http://localhost:4280 and sign up. The account exists only in your own database.

The first start takes a few minutes: it installs packages, then downloads and indexes what the Coach reads. You can start practising before that finishes.

| In `.env` | |
|---|---|
| `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` | An API key |
| `COUCHED_ENGINE=claude-code` and `CLAUDE_CODE_OAUTH_TOKEN` | Your Claude subscription. `claude setup-token` prints the token. Only for running it yourself |
| `COUCHED_ENGINE=demo` | No model: canned replies, to click through |
| `COUCHED_MODEL` | Another model than the usual one |

The evaluations below were run on Claude. OpenAI models haven't been evaluated yet.

Changed `.env`? Run `docker compose up` again. `docker compose down` stops it. `docker compose down -v` also deletes everything in it.

## Run it for other people

There is a separate setup for that: a small server that can't be written to, and settings it won't start without. [How to run it for others](docs/running-it-for-others.md).

It turns on daily limits: $0.50 of AI a person and $10 for the whole site, which you can change at `/admin`. Someone who reaches theirs can come back tomorrow, add their own Claude key, or run Couched themselves. The page shows who comes, how far they get, what it costs and how the feedback does. Messages people send from Contact arrive there too. Nothing else people write is shown.

## How it works

```mermaid
flowchart LR
  You -->|the app| A[Actions]
  CC[Claude Code] -->|MCP| A
  A --> S[Sessions and practice]
  S --> R[Rules in code<br/>time, risk, what stays hidden]
  S --> M[Patient, evaluator, Coach<br/>one checked call each]
  M --> K[(Rubrics, scales and<br/>real exchanges)]
  S --> D[(Postgres)]
```

- **Nothing tells the patient what to feel.** They get who they are and what was said, and answer. A second call then notes how that went for them, for the feedback, and code keeps it within bounds. Asked about suicide openly, they don't deny it.
- **Feedback can't cheat.** It sees only what was said up to that moment, never what the patient is hiding.
- **Every citation is real.** Search is full text and vectors together, in Postgres, with a local embedding model. Passages that weren't given to the model are dropped from its answer.
- **The app, the Coach and MCP use the same actions.** There is one way to do each thing.

More: [how it works in detail](docs/SPEC.md), [why model calls aren't agents](docs/decisions/001-structured-calls.md).

## How good is the feedback?

There is a set of moments with a known right answer: good and poor replies, risk missed and risk handled, boundaries crossed. In the last run, each tried once, it got 111 of 111 right. [See all of it](docs/evals.md), including anything that failed.

**No clinician has checked these answers yet.** They show the feedback is consistent with published guidance, not that experts would agree. If you are a therapist or supervisor and would rate some replies, please open an issue.

```bash
docker compose exec app pnpm evals     # about 180 model calls, each case three times
```

## Tests

```bash
docker compose exec app pnpm check     # types, lint, format, tests
sh scripts/scan.sh                     # secrets, risky code, the Dockerfile
```

The rules are tested without a model, sessions against a real Postgres, and the whole app in a browser against the image that goes to production. [What is tested, and how](docs/SPEC.md#tests).

## What it isn't

Couched is for practising conversations. It is not therapy, clinical supervision or a medical device, and its ratings must not be used to grade or assess anyone. Patients are invented, and feedback can be wrong, including about risk: take anything you would act on to your clinical supervisor. Never describe a real client.

If you need support yourself, [find a helpline](https://findahelpline.com).

## Built with

[Agent-Native](https://github.com/BuilderIO/agent-native), React, TypeScript, Postgres with pgvector, and Zod. Sources the Coach reads, with their licences: [docs/SPEC.md](docs/SPEC.md#8-knowledge-rag).

[MIT](LICENSE)
