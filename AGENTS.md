# Working on Couched

Everything runs in Docker; don't install Node or Postgres on the machine.

- `docs/SPEC.md` says how it works and why. Keep it true when behaviour changes.
- Anything a person can do is an action in `actions/`. The app, the Coach and MCP all call the same one.
- A new action also goes in `server/our-actions.ts`, or the site won't answer to it, and in `actions/who-may.db.test.ts`, which says who may use it.
- Rules live in `server/domain/` as plain tested functions, not in prompts.
- How patients talk is the first version's prompt, kept as it was (`server/agents/patient.ts`). Don't add rules to it, and don't hold back or rewrite what they say. (Ours are the week they had, and that the therapist's words were said out loud.) The same goes for **What could I say?** (`server/agents/suggester.ts`), but for one line of ours: use the whole conversation, not only their last message.
- Models are called only through `server/llm/generate.ts`.
- What a patient hasn't said never leaves the server: not in a result, not in feedback, not to the Coach. One exception is safety: feedback says when risk was there and wasn't asked about, but never what it was, and not in the first few replies, when it was too early to ask. The other way out is the therapist's own choice: **Full profile** (`get-patient-profile`, `edit-patient-profile`) and **What changed** (`get-patient-changes`), only in the app, never for the Coach or MCP. And the admin's **Data** page (`list-tables`, `read-table`) shows the database, read only: a column that could hold a secret stays hidden (`server/domain/data-columns.ts`).
- Migrations in `server/plugins/db.ts` are append-only.
- Write for a therapist, not a developer: short, plain, no jargon. Nothing is judged until asked.
- Code is wrapped by `pnpm format`. Prose in strings (prompts, action descriptions, rubrics) stays one string however long: breaking it changes nothing for the reader and risks changing what the model is told. A long pattern is written one alternative per line, with `anyOf` (`server/domain/patterns.ts`).

- Tests that need a database end in `.db.test.ts` and get their own Postgres. Tests of the page are `.test.tsx`.

Before calling something done:

```bash
docker compose exec app pnpm check     # types, lint, format, tests, doctor
```

When the page, sign-in, the gate (`server/security/gate.ts`) or the Docker files change, also go through it in a browser, on the production image:

```bash
docker compose -f compose.e2e.yaml build app
docker compose -f compose.e2e.yaml run --rm browser
docker compose -f compose.e2e.yaml down -v
```

When dependencies or the Dockerfile change, also scan, with the image from that build: `sh scripts/scan.sh image`.
