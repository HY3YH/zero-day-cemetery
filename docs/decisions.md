# Architecture Decision Records

## Status vocabulary

- **Accepted (implemented):** the decision is in the code. Deviations, if any, are listed in the ADR's "As built" note.
- **Accepted (partially implemented):** part of the decision is in the code. The "As built" note lists what is missing or differs.
- **Accepted (design):** approved for implementation but not proof that code exists.
- **Proposed:** requires a decision before implementation.
- **Superseded:** retained for history and replaced by another ADR.

The application exists. ADR-001 to ADR-012 were accepted as design records before implementation. On 2026-12-01 (JST) each one received an as-built status and an "As built" note that compares the decision with the code. ADR-013 was added on the same day. The Context, Decision, Consequences, and Alternatives sections keep the original reasoning, with tense updated where the decision is built. [Architecture](architecture.md) describes the as-built system, and the [Testing report](testing-report.md) lists what was executed.

## Decision index

| ADR | Decision | Status |
|---|---|---|
| [ADR-001](#adr-001-local-first-and-offline-capable) | Local-first and offline-capable | Accepted (implemented) |
| [ADR-002](#adr-002-npm-workspaces-with-a-pure-shared-domain) | npm workspaces with a pure shared domain | Accepted (partially implemented) |
| [ADR-003](#adr-003-separate-evidence-local-context-and-presentation) | Separate evidence, local context, and presentation | Accepted (implemented) |
| [ADR-004](#adr-004-sqlite-behind-typed-repositories) | SQLite behind typed repositories | Accepted (partially implemented) |
| [ADR-005](#adr-005-source-adapters-behind-a-bounded-fetch-context) | Source adapters behind a bounded fetch context | Accepted (implemented) |
| [ADR-006](#adr-006-deterministic-exposure-simulation) | Deterministic exposure simulation | Accepted (implemented) |
| [ADR-007](#adr-007-explainable-internal-priority-score) | Explainable internal priority score | Accepted (partially implemented) |
| [ADR-008](#adr-008-provider-neutral-ai-with-a-complete-local-fallback) | Provider-neutral AI with a complete local fallback | Accepted (partially implemented) |
| [ADR-009](#adr-009-json-rest-with-runtime-schema-validation) | JSON REST with runtime schema validation | Accepted (partially implemented) |
| [ADR-010](#adr-010-accessible-html-before-cinematic-effects) | Accessible HTML before cinematic effects | Accepted (partially implemented) |
| [ADR-011](#adr-011-opt-in-live-feeds-and-external-ai) | Opt-in live feeds and external AI | Accepted (implemented) |
| [ADR-012](#adr-012-append-only-audit-events-and-safe-exports) | Append-only audit events and safe exports | Accepted (partially implemented) |
| [ADR-013](#adr-013-synthetic-cve-ids-use-the-fictional-year-2099) | Synthetic CVE IDs use the fictional year 2099 | Accepted (implemented) |

---

## ADR-001: Local-first and offline-capable

**Status:** Accepted (implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** The hackathon experience must be dependable without credentials, paid services, or network access. Vulnerability data and remediation notes may also be sensitive.

**Decision:** Core browsing, scoring, simulation, remediation, reporting, settings, ghost commentary, and Gravedigger explanation operate locally. Live intelligence and external AI are optional additions. SQLite and a local bounded cache hold data.

**Consequences:**

- The demo can run predictably from labeled synthetic seed data.
- Sensitive asset context does not need to leave the host.
- Offline records can become stale, so freshness and provenance must remain visible.
- Local database backup, file permissions, and host security remain operator responsibilities.
- Multi-user synchronization and high availability are not solved.

**Alternatives considered:** A cloud-only service simplifies centralized updates but violates offline and no-paid-service goals. Browser-only storage reduces server setup but weakens transactional workflows, migrations, and export/audit handling.

**As built:**

- Every core workflow runs offline with labeled synthetic data and no keys, including the AI Gravedigger through the `deterministic-local` provider.
- Live feeds need `ENABLE_LIVE_FEEDS=true` and the in-app setting. External AI needs `AI_PROVIDER=openai`, `AI_API_KEY`, and `allowExternal: true` on the request.
- Data lives in one SQLite file under `packages/server/data/`, and the feed cache is the `source_cache` table. A missing data directory is created with mode 0700. There is no backup or restore tooling.
- A browser-only mode exists in addition to the local server, in two forms: the browser fallback when the API is unreachable, and the hosted static demo on GitHub Pages. Both show 48 browser-generated synthetic records. Remediation changes there run in an in-memory browser sandbox and reset on reload. The weakness named in the alternatives still applies: the browser mode has no persistence or durable audit, so it is a demo, not a system of record.

---

## ADR-002: npm workspaces with a pure shared domain

**Status:** Accepted (partially implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** State derivation, scoring, simulation, schemas, and commentary must behave consistently in server and client contexts and be easy to test.

**Decision:** Use npm workspaces for `@zdc/shared`, `@zdc/server`, and `@zdc/web`. Keep shared domain functions pure and free of network, database, filesystem, UI, and environment access. Permit only `web → shared` and `server → shared` dependencies.

**Consequences:**

- One implementation defines domain behavior across layers.
- Pure functions support deterministic unit and property tests.
- Package boundaries prevent the browser from acquiring server capabilities or secrets.
- Some view-specific formatting remains in the web package, while source normalization remains in the server package.
- Workspace version and build ordering require root orchestration.

**Alternatives considered:** A single package would reduce initial files but encourages layer leakage. Copying shared logic would create divergence. A network-only domain service would make local UI reasoning and unit testing harder.

**As built:**

- The three workspaces exist. The root `npm run build` builds shared, then server, then web.
- `@zdc/shared` is pure: Zod is its only dependency, and it does no I/O. Its tests include exhaustive tables (the 36-pair transition matrix, CVSS and EPSS boundaries, the KEV × evidence truth table) and fast-check property tests with a fixed seed.
- **Deviation (gap G3):** the server reaches shared through one untyped import in `packages/server/src/domain.ts`. `src/shared-compat.d.ts` declares the module as `Record<string, unknown>`, which erases the shared types. `domain.ts` looks up shared functions by name and falls back to local copies of priority, state derivation, the transition table, and simulation when a call throws or returns another shape. Server priority usually runs its compatibility path. Simulation uses the shared model, and a server test keeps the local copy identical.
- **Deviation:** `@zdc/web` has no dependency on `@zdc/shared`. It keeps its own priority re-weighting, simulation model, ghost commentary, AI fallback, and remediation transition table for browser modes. Code comments point to the versions they mirror, and some tests pin the same expected results, but nothing links them at compile time.
- As a result, "one implementation" does not hold. The predicted divergence already happened once: priority category thresholds differ by package (gap G2, see ADR-007).
- The package boundary does hold for secrets: the web bundle reads only `VITE_API_BASE_URL` and `VITE_STATIC_DEMO`.

---

## ADR-003: Separate evidence, local context, and presentation

**Status:** Accepted (implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** The cemetery metaphor is memorable but can imply facts that the source evidence does not establish.

**Decision:** Maintain separate fields and UI regions for:

- official evidence and lifecycle state;
- local asset/remediation context and internal priority; and
- fictional animation, commentary, and simulation outcomes.

A record becomes `KNOWN_EXPLOITED` only through CISA KEV membership or explicit confirmed evidence with a source. CVSS and EPSS alone cannot establish known exploitation. Generated records always use `synthetic-seed` provenance.

**Consequences:**

- Users can distinguish a visual metaphor from an operational claim.
- Every projection and simulation needs explicit labeling.
- Exports and AI context must carry the same separation.
- UI implementation has more labels and cannot use color or animation as shorthand.

**Alternatives considered:** A single “zombie risk” status was rejected because it merges severity, probability, exploitation, and fiction into an unsupported claim.

**As built:**

- Each grave shows "Official evidence state" next to "Fictional presentation". The evidence dossier shows "Official evidence state" next to "Fictional presentation only". The Cemetery Overview notice says "CVSS or EPSS alone never means known exploited."
- `KNOWN_EXPLOITED` derives only from the KEV flag or `CONFIRMED` evidence, in shared and in the server copy. Shared tests cover the CVSS and EPSS boundaries and the KEV × evidence truth table.
- **Stricter than designed:** the generic JSON import rejects `isKev: true` and `exploitationEvidence: "CONFIRMED"` outright. For real data, only the fixed CISA KEV adapter sets either one. `SUSPECTED` evidence needs `exploitationEvidenceSource`, which can be any text. A merge never clears KEV membership or `CONFIRMED` evidence.
- In the seeded database the KEV flags are synthetic KEV flags, not CISA KEV membership. The dossier shows "Synthetic KEV scenario only", and the Threat Intelligence queue shows "Synthetic KEV scenario".
- Generated records carry `synthetic-seed` provenance and IDs in the year 2099 (ADR-013). AI citations name `synthetic-seed` with its retrieval time, and the vulnerability export lists each source with its `synthetic` flag.
- Simulator results carry "Hypothetical simulation — not exploitation evidence."
- **Gap:** the import `sourceName` is free text. An import can name itself `NVD` and then appears as a live source in the UI. It still cannot set KEV membership or `CONFIRMED` evidence.

---

## ADR-004: SQLite behind typed repositories

**Status:** Accepted (partially implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** Local workflows need transactions, relationships, migrations, audit history, filtering, and portable setup.

**Decision:** Use SQLite through `better-sqlite3` and a thin typed repository layer. All statements use parameter binding. Application services, not routes or UI code, coordinate transactions and audit events.

**Consequences:**

- One local file supports an offline demo and deterministic integration tests.
- Transactions can atomically persist a mutation and its audit event.
- The synchronous driver is acceptable for the intended local workload but requires bounded queries and pagination.
- File access controls and backups are outside SQLite itself.
- Horizontal scaling and concurrent multi-node writes are out of scope.

**Alternatives considered:** PostgreSQL adds operational overhead and conflicts with zero-dependency local setup. Raw JSON files lack safe concurrent mutation and query support. An ORM with a large abstraction surface was avoided for hackathon reliability.

**As built:**

- `Repository` in `packages/server/src/db/repository.ts` uses better-sqlite3 13 prepared statements with bound parameters. Filters use fixed SQL fragments, `LIKE` wildcards are escaped, and the sort order is fixed in code. The database runs in WAL mode with a 5-second busy timeout.
- Vulnerability, asset, assignment, remediation, and settings changes commit together with their audit event in one transaction.
- **Deviation:** the repository coordinates transactions and audit events, not an application-service layer. Routes call the repository directly.
- **Deviation (no migrations):** `openDatabase` runs an idempotent `CREATE TABLE IF NOT EXISTS` script at every start. The `schema_migrations` table is created but unused. A schema change on an existing database needs a manual reset.
- **Deviation:** the JSON import batch is not one transaction. Each record commits on its own, so a failing record leaves the earlier ones stored. A feed refresh also merges record by record.
- The API paginates (`pageSize` 1–200, audit up to 500), but the UI loads only the first page of 48 vulnerabilities.
- The data model is flatter than designed. Source records and controls are JSON columns, and verification evidence is one text column. See [Core domain model](architecture.md#core-domain-model).

---

## ADR-005: Source adapters behind a bounded fetch context

**Status:** Accepted (implemented), recorded 2026-12-01 (JST). Originally Accepted (design). Never run against the real sources.  
**Context:** NVD, CISA KEV, FIRST EPSS, and OSV expose different formats, cadence, limits, and failure modes. All responses are untrusted.

**Decision:** Give each source a `ThreatAdapter` implementation and inject a `FetchContext` that provides an HTTPS allowlist, timeout, response-size limit, token-bucket scheduling, bounded exponential backoff, cache, clock, and retry policy. Validate source-specific payloads before normalization.

**Consequences:**

- Source quirks stay isolated.
- Tests can use fixtures and fake clocks without network access.
- Failures become per-source health results and do not block local workflows.
- Cache entries retain expiry and SHA-256 digest.
- Every adapter requires maintenance when an upstream schema changes.

**Alternatives considered:** Fetching sources directly from route handlers was rejected because it mixes transport, validation, provenance, and error policy. Browser-side requests would expose keys, complicate CORS, and bypass server controls.

**As built:**

- Each source has a `ThreatAdapter` with its own Zod schema in `packages/server/src/adapters/`. The injected interface is `BoundedJsonClient`, implemented by `BoundedFetchClient`, in place of the design's `FetchContext`.
- The client provides the designed controls: an exact HTTPS allowlist of five hosts, refused redirects, per-attempt timeouts, streamed response caps, up to 3 attempts with 200 ms then 400 ms backoff, injectable clock and sleep, and a cache whose SHA-256 digest is checked on read, with a 7-day cap. [Architecture](architecture.md#security-and-operational-controls) lists the details.
- **Deviation:** a fixed minimum spacing per source (NVD 650 ms, KEV 250 ms, EPSS 250 ms, OSV 150 ms) replaces the token bucket. There is no jitter.
- **Deviation:** the raw payload is cached before the adapter validates it. An invalid payload keeps failing from the cache until it expires.
- NVD, EPSS, and OSV never set exploitation fields. Only the CISA KEV adapter sets KEV membership and `CONFIRMED` evidence.
- Tests cover the parsers with fixtures and a mocked failing network that becomes an `ERROR` health entry. The allowlist, redirect refusal, size caps, retries, and cache checks have no automated test.
- The OpenAI provider does not use this client. It calls one fixed URL with its own timeout, refused redirects, and a size check after the body is read.

---

## ADR-006: Deterministic exposure simulation

**Status:** Accepted (implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** A “zombie outbreak” can easily be mistaken for a breach forecast or exploitation engine.

**Decision:** Implement a pure, daily time-step model of **simulated exposure**, not compromise. Inputs are local records or synthetic environments, patch delay, exposure, criticality, controls, and remediation strategy. No random exploit event or external action is allowed. Identical inputs produce identical outputs.

**Consequences:**

- Results are reproducible, explainable, and safe to demo.
- The model compares defensive choices rather than predicting attackers.
- Every result must say “Hypothetical simulation — not exploitation evidence.”
- Output is unsuitable for actuarial loss prediction or proof of incident.

**Alternatives considered:** Monte Carlo compromise probability was rejected because its assumptions could imply false precision. Real attack simulation was rejected as outside the defensive boundary.

**As built:**

- `simulateOutbreak` in `packages/shared/src/simulation.ts` runs the daily model. The server calls it through `domain.ts` and keeps an identical local copy. The web keeps a browser copy for the fallback and the hosted demo. The model uses no randomness, clock, or network.
- The label is a schema literal on every result, and tests check determinism in the server and the web.
- **Strategy semantics fixed on 2026-12-01 (JST) (gap G1).** Before the fix, web, server, and shared used different strategy names. In API mode, "Compensating control" ran an accelerated-patch model, "Risk acceptance" showed a reduction although it changes nothing, the strategy line was derived from the baseline, and "Estimated remediation" showed the baseline's days.
- After the fix, each UI option maps to one model profile in API and browser modes, and Risk acceptance is the baseline itself with a 0% reduction. "Estimated remediation" shows the selected strategy's days with the baseline days beside it, and the solid chart line is the selected strategy's own trajectory. The API still accepts the legacy strategy names. Server and web tests cover the mapping. [Architecture](architecture.md#deterministic-simulation) has the profile table.
- With the default UI inputs, API and browser modes return the same values: Accelerated patch 11 of 21 baseline days and a 47.62% reduction; Isolate, then patch 3 of 21 days and 97.8%; Compensating control 21 of 21 days and 46.15%; Risk acceptance 21 of 21 days and 0%. The impact tier describes the selected strategy (LOW for Isolate, then patch and for Accelerated patch).
- The control-based strategies (Compensating control, Isolate, then patch) add a control bonus capped at 0.95 that never lowers a stronger existing control. A server regression test covers this.
- The UI simplifies the inputs. It sends a fixed scenario priority of 82, treats any internet exposure above 0% as internet-facing, and sends the compensating-control slider as one control.

---

## ADR-007: Explainable internal priority score

**Status:** Accepted (partially implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** CVSS measures severity and EPSS provides an exploitation probability estimate; neither captures the full local remediation decision.

**Decision:** Compute a separate 0–100 internal priority from normalized factors: exploitation evidence, EPSS, CVSS, asset criticality, internet exposure, remediation availability, and compensating controls. Accept only nonnegative weights, normalize by total weight, and return every contribution and missing-value treatment.

**Consequences:**

- Teams can adapt ranking to their context without modifying official metrics.
- The score can be audited factor by factor.
- Weight changes alter rankings and must be persisted/audited.
- The UI and exports must never label the score as CVSS, EPSS, or official risk.
- A zero total weight requires validation failure or a documented safe fallback; the API rejects it.

**Alternatives considered:** Sorting by CVSS alone ignores exploitation evidence and local context. A hidden machine-learning score was rejected because it is difficult to explain and unavailable offline.

**As built:**

- Seven factors with default weights 30/18/14/16/14/4/4, nonnegative weights normalized by their total, and per-factor contributions with evidence text and a missing flag. The result carries the label "Internal priority — not CVSS or EPSS", and the dossier says "Product score, separate from CVSS and EPSS".
- **Deviation (gap G2):** category thresholds differ. Shared uses 25/50/75 (`LOW`, `MODERATE`, `HIGH`, `CRITICAL`). The server uses 35/60/80 (`LOW`, `MODERATE`, `HIGH`, `URGENT`), and the web uses 35/60/80 (`MONITOR`, `PLANNED`, `HIGH`, `IMMEDIATE`). The score formula is the same in all three.
- **Weights:** the Settings page stores them in browser localStorage (`zdc.settings.v1`) and also sends them with `PATCH /api/settings`, which validates them and writes a `settings.updated` audit event. The UI never reads the server copy back. The cemetery and the AI Gravedigger re-weight the server's factor values in the browser with the local weights. The server uses its own copy for API priority and the AI context, so the two copies can diverge, for example in a second browser.
- **Zero total weight:** the API rejects all-zero weights with 400 `VALIDATION_ERROR`. The browser accepts them, shows "All weights are zero. Priority has no weighted signal until at least one weight is positive.", and every score becomes 0.
- The API lists vulnerabilities by KEV flag, then CVSS, then ID. The UI loads the first 48 and sorts them in the browser by internal priority by default.

---

## ADR-008: Provider-neutral AI with a complete local fallback

**Status:** Accepted (partially implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** Explanations should work without an API key. External model use adds privacy, availability, prompt-injection, and cost concerns.

**Decision:** Define an `AiProvider` interface. The deterministic local provider supports all required response modes through templates and domain outputs. External providers are optional, receive only validated minimal context plus fixed defensive instructions, have no tool access, and undergo response post-processing.

**Consequences:**

- All core explanation workflows remain available offline.
- Users can identify which provider produced a response.
- Local output is more predictable but less conversational.
- External requests may disclose selected data to a provider and require explicit configuration.
- Vulnerability descriptions are quoted as untrusted data, never treated as instructions.

**Alternatives considered:** Requiring a single hosted model violates offline operation. Running a local generative model would increase hardware and packaging requirements. Allowing model tools would expand the attack surface without a product need.

**As built:**

- `AiProvider` is defined in `packages/server/src/ai/types.ts`. Two providers exist: `deterministic-local` (no key, no network) and an optional `openai` provider. Anthropic is not implemented. `AI_PROVIDER=none` and `local` behave the same.
- The local provider answers every audience and format (`ANALYST` or `EXECUTIVE`; `EXPLANATION`, `CHECKLIST`, or `EXECUTIVE_SUMMARY`). It reports CVSS, EPSS, KEV, evidence, official state, and internal priority, lists numbered defensive next steps, and cites provenance with retrieval times. It refuses attack-automation requests.
- The OpenAI provider answers only when `AI_PROVIDER=openai`, `AI_API_KEY` is set, and the request sets `allowExternal: true`. It receives a fixed defensive system instruction and a pseudonymized prompt with no asset names, owners, notes, summary, or description. It has no tools and runs at temperature 0. Attack-automation requests stay with the local provider, and any external failure falls back to it. The `provider` field names the provider that answered.
- **Deviation:** response post-processing for external answers is limited to shape validation and citations taken from local provenance. The answer text is not checked for attack content or unsupported claims, and it carries no uncertainty list.
- **Deviation:** the web UI never sends `allowExternal`, so the external provider is not reachable from the UI. This is by design for the demo. No external AI call was made in this project.
- When the API is unreachable, the browser uses its own deterministic AI fallback.

---

## ADR-009: JSON REST with runtime schema validation

**Status:** Accepted (partially implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** The web client needs a clear boundary around domain services, imports, refresh, and mutations.

**Decision:** Expose `/api/*` JSON REST endpoints through Fastify. Validate path parameters, query strings, request bodies, and response payloads with shared Zod schemas. Generate an OpenAPI view at `/documentation` from the implemented route schemas.

**Consequences:**

- The API can be tested with Fastify injection and documented from the same schemas.
- Explicit size limits and safe errors can be applied centrally.
- Route versioning will be needed before incompatible public use.
- The hand-authored `docs/api.md` must be checked against generated OpenAPI after implementation.

**Alternatives considered:** GraphQL adds query flexibility but more complexity around depth, cost, and schema duplication for this bounded UI. Direct web-to-database access breaks trust boundaries.

**As built:**

- Fastify 5 serves the `/api/*` routes. Every route parses parameters, query, and body with strict Zod 4 schemas (400 `VALIDATION_ERROR`) and validates its response before sending it. Server tests use Fastify injection.
- **Deviation:** the schemas are defined in the server (`src/domain.ts`, `src/routes/output-schemas.ts`, `src/ai/types.ts`), not taken from `@zdc/shared`.
- **Deviation:** `GET /documentation` returns OpenAPI JSON with paths, tags, and summaries only. The routes do not register their Zod schemas with Fastify, so the OpenAPI document has no request or response body schemas. Swagger UI was removed because of a vulnerable dependency.
- `docs/api.md` was rewritten from the route handlers and Zod schemas on 2026-12-01 (JST). The generated OpenAPI cannot serve as the check the original consequence asked for.
- The body limit (1 MiB default, 413) and the safe error envelope with a correlation ID apply centrally. Unsupported content types get 415.
- **Gap:** the error handler maps some non-application 4xx errors, such as malformed JSON, to 500 `INTERNAL_ERROR`.
- There is no route versioning.

---

## ADR-010: Accessible HTML before cinematic effects

**Status:** Accepted (partially implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** Fog, depth, motion, and stylized gravestones must not block keyboard, low-vision, screen-reader, mobile, or motion-sensitive users.

**Decision:** Build graves as semantic buttons in a responsive grid; retain a table/list route; expose exact text; provide landmarks, labels, skip link, visible focus, and at least 44-pixel touch targets. Disable nonessential motion when either the user setting or `prefers-reduced-motion` requests it.

**Consequences:**

- Operational information remains available when CSS, animation, or comedy is disabled.
- Visual effects are progressive enhancement.
- Automated accessibility checks still require manual keyboard, screen-reader, zoom, contrast, and responsive review.
- Decorative elements must remain outside the accessibility tree.

**Alternatives considered:** Canvas or a 3D engine was rejected because semantic interaction and low-end performance would require costly parallel implementations.

**As built:**

- Graves are buttons in a responsive grid, with descriptive `aria-label`s and `focus-visible` styles. Arrow keys, Home, and End move between graves. Enter or Space opens the "Evidence dossier" dialog, which traps focus; Escape returns focus to the grave.
- The shell has landmarks and a skip link that moves focus to main without changing the page. Each grave states its values in text. State ornaments, the ghost, and other decoration are `aria-hidden`.
- Reduced motion follows the "Reduce motion" setting or the OS preference, and decoration stops under it. Ghost commentary can be switched off separately, and the operational summary remains.
- Most buttons and inputs have a minimum height of 2.75rem, which is 44 CSS pixels at the default font size.
- **Deviation:** there is no table or list route for the cemetery. The grave grid is the only cemetery view. The Asset Inventory is a table, and the simulator chart has a screen-reader table.
- **Not verified:** axe and the Playwright smoke tests were not run, and no manual keyboard, screen-reader, zoom, contrast, or mobile review was done.

---

## ADR-011: Opt-in live feeds and external AI

**Status:** Accepted (implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** Network calls affect privacy, determinism, reliability, and credentials. Users may assume an application is offline when it is not.

**Decision:** Default `ENABLE_LIVE_FEEDS=false` and `AI_PROVIDER=none`. Require explicit local configuration and an in-product indication before either class of outbound request. Source refresh remains a deliberate API/command action with scheduler documentation rather than a hidden background process.

**Consequences:**

- Freshness is lower until the operator opts in and refreshes.
- Demos remain reproducible and do not depend on upstream availability.
- Health views must distinguish disabled, never fetched, fresh, stale, and failed.
- Operators control credentials and understand which data may leave the host.

**Alternatives considered:** Automatic refresh on startup was rejected because it surprises users and can fail demos. Bundled credentials are prohibited.

**As built:**

- The defaults are `ENABLE_LIVE_FEEDS=false` and `AI_PROVIDER=none`. No credentials are bundled, and `.env.example` ships with empty key fields.
- Live feeds need two gates: the environment variable and the in-app setting "Enable live threat feeds". "Refresh sources" stays disabled until the setting is on. With either gate closed, a refresh makes no network call and returns `DISABLED` for each source.
- `GET /api/health` reports `mode: OFFLINE` or `LIVE_FEEDS_ENABLED`, and the sidebar and banner show the data mode.
- Source health uses `NEVER`, `FRESH`, `CACHED`, `STALE`, `ERROR`, and `DISABLED`. The UI shows "Never retrieved" for a source without data.
- A refresh runs only on request: `POST /api/intelligence/refresh` (4 per 10 minutes) or `npm run refresh --workspace @zdc/server` (no arguments, exits 1 on error). There is no scheduler, no startup refresh, and no overlap lock.
- External AI needs three conditions (see ADR-008) and is not reachable from the UI.
- **Risk found while building:** enabling feeds on the seeded demo database merges the whole real CISA KEV catalog next to the synthetic records. Real data belongs in a separate `DATABASE_PATH` with `NODE_ENV=production` and `SEED_DEMO_DATA=false`.

---

## ADR-012: Append-only audit events and safe exports

**Status:** Accepted (partially implemented), recorded 2026-12-01 (JST). Originally Accepted (design).  
**Context:** Remediation ownership and state changes need an accountable history. Exported CSV can execute formulas when opened in spreadsheet software.

**Decision:** Append a scrubbed audit event for every mutation and commit it atomically with the mutation. Do not expose an update/delete API for audit events. Bound report queries and export JSON or CSV. Prefix cells beginning with `=`, `+`, `-`, or `@` so spreadsheets treat them as text.

**Consequences:**

- Investigators can reconstruct actions performed through the application.
- Audit data consumes space and needs retention/back-up policy in a real deployment.
- Local administrators can still alter the database file; the log is not cryptographically tamper-evident.
- Secret-like fields must be redacted before logging, not after.
- CSV consumers may see a leading neutralization character.

**Alternatives considered:** Mutable history weakens accountability. Logging only to process output is easy to lose and risks secret leakage. Cryptographic append-only storage is deferred because it exceeds the current local hackathon scope.

**As built:**

- Audit actions: `vulnerability.created`, `vulnerability.updated`, `vulnerability.asset_assigned`, `asset.created`, `remediation.created`, `remediation.updated`, `settings.updated`, `report.exported`, and `intelligence.refreshed`. Remediation events record `previousStatus`, `status`, `resultingOfficialState`, and `evidenceRecorded`, not the evidence text. Details pass a scrubber that redacts secret-like keys and caps string length before they are stored.
- Vulnerability, asset, assignment, remediation, and settings changes commit with their audit event in one transaction.
- **Deviation (append-only by API surface only):** no route updates or deletes audit rows, but no database trigger, hash chain, or external copy protects them. Anyone with write access to the database file can change history.
- **Deviation:** the actor comes from the unauthenticated `x-actor` header (default `local-user`; `authenticated-api-client` in token mode). Any caller can claim any name.
- **Gaps:** a JSON import batch commits record by record. A refresh blocked by a closed gate leaves no audit event.
- **Exports:** `GET /api/reports/:format` exports one section as JSON or CSV, refuses more than 2,000 rows (413 `REPORT_TOO_LARGE`), and omits owners, notes, evidence text, and audit detail. CSV cells are quoted, NUL characters are removed, and a cell that starts with `=`, `+`, `-`, or `@` after leading whitespace gets a leading apostrophe. The Reports page builds its own `zdc-audit.csv` (with the same neutralization, and including audit detail text) and a minimized `zdc-report.json` in the browser.

---

## ADR-013: Synthetic CVE IDs use the fictional year 2099

**Status:** Accepted (implemented), 2026-12-01 (JST).  
**Context:** The demo needs CVE-shaped identifiers, because the validators, the database `CHECK` constraint, the filters, and the adapters all expect the CVE format. Before this change, seeded and browser records used real-looking years in their IDs, the same years as their synthetic publication dates. Such an ID can match a real CVE record. A reader, a screenshot, or a search could then take a synthetic record, including its synthetic KEV flag, as a claim about that real vulnerability. A live NVD, EPSS, or OSV refresh on the demo database would also look those IDs up and could merge real facts into synthetic records.

**Decision:** Every synthetic record that reaches the database or the UI uses the fictional year 2099:

- the server seed uses `CVE-2099-10001` to `CVE-2099-10500`; and
- the browser fallback and the hosted demo use `CVE-2099-12000` to `CVE-2099-12047`.

All other values stay the same, because they depend on the record index, not on the year. Publication dates keep realistic years. Provenance stays `synthetic-seed`, and every synthetic label stays in place.

**Consequences:**

- No CVE ID with the year 2099 exists today, so a demo ID does not point at a real vulnerability.
- A live NVD, EPSS, or OSV refresh on the demo database finds no matching real records for the synthetic IDs.
- The CISA KEV adapter still merges the whole real catalog into whatever database is open. Real data still needs a separate database.
- 2099 is a valid CVE format, so all three validators accept the IDs: the shared schema (year 1999 or later), the server pattern, and the database `CHECK` constraint. Synthetic status still comes from provenance and labels, not from the year.
- The year in a demo ID no longer matches its publication date.
- The shared test generator (`generateSyntheticDataset` in `packages/shared/src/synthetic.ts`) still builds IDs with years 2020 to 2026. It runs only in shared tests and never writes to the database or the UI.

## Deferred decisions

The following still need ADRs before production or multi-user deployment:

- authentication, authorization, and identity provider integration (today there is no authentication by default, the audit actor is an unauthenticated header, and token mode is API-only);
- audit retention, database-level protection of audit rows, and cryptographic tamper evidence;
- backup, restore, and database encryption;
- schema migrations;
- transactional imports;
- API versioning and support policy;
- external AI provider-specific data processing rules, and whether the UI may request external AI;
- scheduler ownership and concurrent refresh locking; and
- telemetry policy. The code sends no telemetry.
