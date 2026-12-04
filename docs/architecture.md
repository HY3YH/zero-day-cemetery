# Architecture

## Document status

**As built, 2026-12-01 (JST).** The application exists in three npm workspaces: `packages/shared`, `packages/server`, and `packages/web`. This document began as the target architecture approved for implementation. It keeps that design and adds **As built** notes wherever the code differs. [Current implementation status](#current-implementation-status) summarizes what exists, what was verified, and the known gaps.

Text labeled **Design**, and the diagrams labeled "original design", record the original intent. **As built** notes describe behavior read from the code or checked in the final gate. Executed checks and their results are in the [Testing report](testing-report.md). This document does not claim any live-feed run, external AI call, run of the Playwright smoke specs, or manual accessibility review. None of them happened.

## Goals and constraints

Zero-Day Cemetery must:

1. work locally without paid services;
2. preserve evidence provenance and avoid unsupported exploitation claims;
3. keep fictional visuals and simulations separate from official state;
4. expose deterministic, explainable domain behavior;
5. isolate optional network and AI integrations from core workflows;
6. enforce input validation, bounded resource use, safe persistence, and auditable mutations; and
7. remain keyboard-usable, responsive, and understandable without color or animation.

It does not scan systems, execute exploits, discover assets, or predict actual compromise.

**As built:** the offline default addresses goals 1 to 5. Goal 6 holds with the gaps listed in [Known gaps](#known-gaps), for example the non-transactional import batch. Goal 7 remains a target: keyboard support, reduced motion, and text for every value exist, but no manual accessibility review was done.

## System context

```mermaid
flowchart TB
  Analyst[Security analyst]
  Owner[Remediation owner]
  Executive[Executive viewer]
  Browser[Zero-Day Cemetery web client]
  Pages["GitHub Pages: static demo bundle"]
  Server["Local API server: Fastify"]
  CLI["Refresh CLI"]
  Store[("Local SQLite database and source cache")]
  Feeds["NIST NVD, CISA KEV, FIRST EPSS, OSV.dev"]
  LLM["Optional OpenAI provider"]

  Analyst --> Browser
  Owner --> Browser
  Executive --> Browser
  Pages -. static files only, no API .-> Browser
  Browser -->|JSON over /api on a local origin| Server
  Server --> Store
  CLI --> Store
  Server -. opt-in bounded HTTPS .-> Feeds
  CLI -. same adapters and gates .-> Feeds
  Server -. API only, opt-in, pseudonymized context .-> LLM
```

The browser and API are separate trust zones even when both run on localhost. External source text, imported files, browser payloads, cached payloads, and AI output are untrusted.

**As built:**

- There are no accounts or roles. The three actors use the same UI.
- Fastify serves only the API. It does not serve the web bundle.
- The refresh CLI (`npm run refresh --workspace @zdc/server`) opens the same database directly and runs the same adapters behind the same two gates as the API route.
- The web client runs in one of four modes:

| Client mode | When | Sidebar label | Data and writes |
|---|---|---|---|
| Connected, synthetic database | The API answers and the database holds synthetic records | LOCAL SYNTHETIC DATA | Seeded synthetic records from SQLite. Remediation writes persist and are audited. |
| Connected | The API answers and the database holds no synthetic records | LOCAL API CONNECTED | Local records from SQLite. |
| Browser fallback | The API does not answer the health check within 2 seconds, or rejects it | BROWSER DEMO MODE | 48 browser-generated synthetic records. Remediation changes run in the browser sandbox. |
| Hosted static demo | Built with `VITE_STATIC_DEMO=true` | STATIC BROWSER DEMO | The same 48 records. The client makes no network request. Remediation changes run in the browser sandbox. |

## Container architecture

### Original design

```mermaid
flowchart LR
  subgraph Client["packages/web: React, TypeScript, Vite"]
    Pages[Pages and navigation]
    Views[Accessible cemetery and workflow views]
    Query[Client query state]
  end

  subgraph API["packages/server: Node.js and Fastify"]
    Routes[Validated REST routes]
    Services[Application services]
    Repo[Typed repository]
    Audit[Audit service]
    AdapterRegistry[Threat adapter registry]
    AIOrchestrator[AI orchestrator]
  end

  subgraph Domain["packages/shared: pure TypeScript"]
    Schemas[Zod schemas and types]
    State[Official-state derivation and transitions]
    Score[Priority scoring]
    Sim[Deterministic simulation]
    Comedy[Deterministic commentary]
    Generator[Synthetic data generator]
  end

  DB[(SQLite)]
  Cache[(Bounded source cache)]
  LocalAI[Deterministic local provider]
  External[External sources and optional LLM]

  Pages --> Views --> Query --> Routes
  Routes --> Services
  Services --> State
  Services --> Score
  Services --> Sim
  Services --> Repo --> DB
  Services --> Audit --> DB
  Services --> AdapterRegistry --> Cache
  Services --> AIOrchestrator --> LocalAI
  AdapterRegistry -. HTTPS .-> External
  AIOrchestrator -. HTTPS .-> External
  Query --> Schemas
  Services --> Schemas
  Services --> Comedy
  Services --> Generator
```

### As built

```mermaid
flowchart LR
  subgraph Client["packages/web: React 18, Vite 8, TanStack Query 5"]
    Pages[Eight hash-routed workspaces]
    Views[Cemetery and workflow views]
    Query[TanStack Query client state]
    ApiClient[API client with response checks]
    Fallback["Browser fallback: demo data, sandbox, local models"]
    Prefs[("localStorage: zdc.settings.v1")]
  end

  subgraph API["packages/server: Fastify 5, better-sqlite3 13"]
    Routes[Zod-validated REST routes]
    Compat["domain.ts compatibility layer"]
    Repo[Repository with audit append]
    Intel[IntelligenceService and four adapters]
    Fetch[BoundedFetchClient]
    AIService[AiService]
    LocalAI["deterministic-local provider"]
    OpenAI[Optional OpenAI provider]
    Seed[Synthetic seed generator]
  end

  subgraph Domain["packages/shared: pure TypeScript, zod only"]
    State[Official-state derivation and transitions]
    Score[Priority scoring]
    Sim[Deterministic simulation]
    TestOnly["Tests only: ghost commentary, AI fallback, synthetic generator"]
  end

  DB[("SQLite: records, audit_events, source_cache")]
  External["NVD, CISA KEV, FIRST EPSS, OSV, OpenAI"]

  Pages --> Views --> Query --> ApiClient --> Routes
  ApiClient -. API unreachable or static build .-> Fallback
  Views --> Prefs
  Routes --> Compat
  Compat -. runtime lookup, local copy on mismatch .-> State
  Compat -. runtime lookup, local copy on mismatch .-> Score
  Compat -. runtime lookup, local copy on mismatch .-> Sim
  Routes --> Repo --> DB
  Routes --> Intel --> Fetch --> DB
  Fetch -. HTTPS allowlist .-> External
  Routes --> AIService --> LocalAI
  AIService -. allowExternal and key .-> OpenAI
  OpenAI -. fixed HTTPS URL .-> External
  Seed --> Repo
```

Differences from the original design:

- There is no separate application-service or audit-service layer. Routes call the `Repository` (`packages/server/src/db/repository.ts`), which runs each mutation and its audit append in one transaction. `src/services/` holds the intelligence refresh service and a priority helper.
- The "threat adapter registry" is `IntelligenceService` with a map of four `ThreatAdapter`s. The "AI orchestrator" is `AiService`.
- The web client never imports `@zdc/shared`. It has its own copies of the domain rules it needs in browser modes (see [Package rules](#package-rules)).
- Shared ghost commentary, the shared AI fallback, and the shared synthetic generator run in shared tests only. The shared Zod schemas run inside shared functions, but neither the server nor the web imports them. The server has its own seed generator (`src/db/seed-data.ts`) and its own local AI provider. The web has its own ghost commentary (`src/lib/ghost.ts`) and AI fallback (`src/lib/local-ai.ts`).

### Package rules

| Package | Owns (design) | Must not own (design) | As built |
|---|---|---|---|
| `@zdc/shared` | Schemas, domain types, state derivation, scoring, simulation, commentary, synthetic generation | Network, filesystem, database, process environment, UI | Holds all of these as pure functions. Zod is its only dependency, and it does no I/O. At runtime only the server uses it, for state derivation, transition checks, priority, and simulation. |
| `@zdc/server` | Fastify routes, services, SQLite repositories, adapters, cache, audit, provider orchestration | UI state or duplicated domain math | Owns these. It also keeps compatibility copies of shared priority, state derivation, the transition table, and simulation in `src/domain.ts` (gap G3). |
| `@zdc/web` | Accessible presentation, routing, forms, filters, query cache | Secrets, direct source fetches, authoritative state transitions | Owns these, holds no secrets, and fetches no external source. It has no `@zdc/shared` dependency and keeps its own priority re-weighting, simulation model, ghost commentary, AI fallback, and remediation transition table. When connected, the API decides persisted transitions. |

Dependency direction is `web → shared` and `server → shared`. Shared code never imports server or web modules.

**As built:** only `server → shared` exists. It is one untyped import in `packages/server/src/domain.ts`. `src/shared-compat.d.ts` declares the module as `Record<string, unknown>`, so the shared types are erased. `domain.ts` looks up shared functions by name and falls back to its own copy when a call throws or returns an unexpected shape. Server priority usually runs this compatibility path. Simulation uses the shared model, and a server test keeps the local copy identical. Shared imports neither package.

## Core domain model

### As-built tables

```mermaid
erDiagram
  VULNERABILITIES ||--o{ VULNERABILITY_ASSETS : affects
  ASSETS ||--o{ VULNERABILITY_ASSETS : receives
  VULNERABILITIES ||--o{ REMEDIATIONS : "addressed by"
  ASSETS |o--o{ REMEDIATIONS : "optional target"

  VULNERABILITIES {
    string id PK "CVE-shaped ID, CHECK constraint"
    string summary
    string description
    string vendor
    string product
    number cvss
    string severity
    number epss
    number epss_percentile
    int is_kev
    string exploitation_evidence
    string exploitation_evidence_source
    string official_state
    int remediation_available
    json provenance_json "up to 32 source records"
  }
  ASSETS {
    string id PK
    string name UK
    int criticality
    string environment
    string owner
    string exposure
    json controls_json
  }
  VULNERABILITY_ASSETS {
    string vulnerability_id PK "also FK"
    string asset_id PK "also FK"
    string relationship
    datetime assigned_at
  }
  REMEDIATIONS {
    string id PK
    string vulnerability_id FK
    string asset_id FK "nullable"
    string owner
    datetime due_date
    string notes
    string status
    json controls_json
    string verification_evidence
  }
  AUDIT_EVENTS {
    int sequence PK
    string id UK
    string actor
    string action
    string entity_type
    string entity_id
    json detail_json
    datetime created_at
  }
  SOURCE_CACHE {
    string cache_key PK
    string source
    json payload_json
    string sha256
    datetime retrieved_at
    datetime expires_at
  }
  SOURCE_HEALTH {
    string source PK
    string status
    datetime last_attempt_at
    datetime last_success_at
    int record_count
  }
  SETTINGS {
    int id PK "always 1"
    json weights_json
    int reduced_motion
    int humor_enabled
    int live_feeds_enabled
  }
```

The schema lives in `packages/server/src/db/schema.ts`.

### Differences from the original domain model

The original design modeled `VULNERABILITY_SOURCE`, `ASSIGNMENT`, `REMEDIATION_TASK`, `CONTROL`, `VERIFICATION_EVIDENCE`, and `AUDIT_EVENT` as separate entities. As built, the model is flatter:

- Source records are a JSON array on the vulnerability (`provenance_json`). Entries are merged by source name and source record ID, newest first, up to 32. Cache digest and expiry live in `source_cache` per request, not per record.
- Compensating controls are JSON arrays on assets and on remediation tasks, not a table.
- Verification evidence is one text column on the task. A later update overwrites it. The audit event records only whether evidence was present.
- Assignments have no ID. Their key is the vulnerability and asset pair, with relationship `AFFECTED`, `POTENTIALLY_AFFECTED`, or `REMEDIATED`. Remediation tasks point to the vulnerability and an optional asset, not to an assignment.
- Audit events reference entities by type and ID only, without foreign keys.
- `official_state` is stored and recalculated by the repository after each relevant change.
- A `schema_migrations` table is created but unused.

Descriptions, notes, evidence text, and source content are untrusted data. Rendering relies on framework escaping; no raw HTML rendering is permitted.

**As built:** a source search on 2026-12-01 (JST) found no `dangerouslySetInnerHTML` or `innerHTML` in `packages/web/src`. The client shows provenance and citation links only for `https` URLs.

## Evidence model

Three data planes remain separate:

1. **Official evidence plane.** CVE identity, CVSS, EPSS, CISA KEV membership, explicit exploitation evidence, source records, and official lifecycle state.
2. **Local context plane.** Assets, business criticality, exposure, controls, assignments, remediation tasks, verification, settings, and the internal priority score.
3. **Presentation plane.** Cemetery art, ghost commentary, fog, animation, and hypothetical simulation output.

Presentation state cannot mutate evidence fields. A simulated “rising” does not set `KNOWN_EXPLOITED`. A high CVSS or EPSS value also does not set `KNOWN_EXPLOITED`.

Synthetic data is a fourth provenance class, not a substitute for evidence. Every generated record carries `provenance: "synthetic-seed"` and remains visibly labeled across detail views, simulations, AI context, reports, and exports.

**As built:**

- Each grave shows "Official evidence state" next to "Fictional presentation". The evidence dossier shows "Official evidence state" next to "Fictional presentation only".
- For real data, only the fixed CISA KEV adapter sets KEV membership and `CONFIRMED` evidence. The JSON import rejects `isKev: true` and `exploitationEvidence: "CONFIRMED"`. The NVD, EPSS, and OSV adapters never set exploitation fields. A merge never clears KEV membership or `CONFIRMED` evidence.
- In the seeded database the KEV flags are synthetic KEV flags, not CISA KEV membership. The dossier shows "Synthetic KEV scenario only".
- Seeded records carry a `synthetic-seed` provenance entry with `synthetic: true`. `GET /api/health` reports the count as `syntheticRecords`, and the UI shows the sidebar label, a banner, and "Synthetic demo" badges. The client treats any source name containing "synthetic" as synthetic.
- Synthetic IDs use the fictional year 2099 ([ADR-013](decisions.md#adr-013-synthetic-cve-ids-use-the-fictional-year-2099)): `CVE-2099-10001` to `CVE-2099-10500` in the seed and `CVE-2099-12000` to `CVE-2099-12047` in the browser.

## Official-state derivation

State is derived in this precedence order:

```mermaid
flowchart TD
  Start[Derive official state] --> A{All active assignments verified?}
  A -- yes --> Remediated[REMEDIATED]
  A -- no --> B{Verification failed after remediation?}
  B -- yes --> Reopened[REOPENED]
  B -- no --> C{Active remediation task?}
  C -- yes --> InProgress[REMEDIATION_IN_PROGRESS]
  C -- no --> D{CISA KEV or confirmed evidence?}
  D -- yes --> Known[KNOWN_EXPLOITED]
  D -- no --> E{High or critical severity AND high local exposure?}
  E -- yes --> Critical[CRITICAL]
  E -- no --> F{Elevated EPSS or suspected evidence?}
  F -- yes --> Watch[WATCHLIST]
  F -- no --> Dormant[DORMANT]
```

The derivation is a shared pure function. Persisted source facts and task state are inputs; the Halloween presentation is not.

**As built:** `deriveOfficialState` exists in `packages/shared/src/state.ts`, with a server copy in `src/domain.ts` that uses the same order. "High local exposure" means an assigned asset with `INTERNET` exposure. "Elevated EPSS" means EPSS of at least 0.1. On the server, `REOPENED` applies when a task has failed and no task is active. The web sandbox uses a simpler order for browser records: any failed task reopens the record, any active task means remediation in progress, and only verified tasks mean remediated. Otherwise a browser record keeps its evidence state.

### Remediation task state machine

```mermaid
stateDiagram-v2
  [*] --> OPEN
  OPEN --> IN_PROGRESS
  OPEN --> CANCELLED
  IN_PROGRESS --> VERIFYING
  IN_PROGRESS --> CANCELLED
  VERIFYING --> VERIFIED: verification succeeds
  VERIFYING --> FAILED: verification fails
  FAILED --> IN_PROGRESS: remediation restarts
  FAILED --> CANCELLED
  VERIFIED --> [*]
  CANCELLED --> [*]
```

A failed verification reopens the vulnerability. Verification success permits `REMEDIATED` only when all active assignments are addressed.

**As built:**

- The table allows 8 of the 36 ordered status pairs. `FAILED → CANCELLED` was missing from the original diagram and is now shown above. Shared, the server copy, and the web sandbox use the same table.
- The API creates tasks only in `OPEN` or `IN_PROGRESS`. An invalid transition returns 409 `CONFLICT`.
- `VERIFIED` and `FAILED` need verification evidence. The API requires non-empty text in the same request that differs from the evidence already stored on the task, and otherwise returns 400 `VALIDATION_ERROR` ("New verification evidence is required for VERIFIED and FAILED statuses"). The text of an earlier failed verification therefore cannot close a task. The UI asks for at least 5 characters.
- A same-status update, for example a notes-only edit, also returns 409. This is a known gap.

## Internal priority model

The internal priority score is local decision support, not an official standard:

$$
priority = 100 \times \frac{\sum_i weight_i \times factor_i}{\sum_i weight_i}
$$

All weights are nonnegative and normalized by their total. The defaults are:

| Factor | Normalization | Default weight |
|---|---|---:|
| Exploitation | `1.0` for KEV/confirmed, `0.45` suspected, otherwise `0` | 30 |
| EPSS | Probability in `[0,1]` | 18 |
| CVSS | Base score divided by 10 | 14 |
| Asset criticality | Maximum assigned criticality divided by 5 | 16 |
| Exposure | Internet `1`, limited `0.5`, internal `0.15` | 14 |
| Remediation availability | Available `1`, unavailable `0.35` | 4 |
| Controls | `1 - maximum control effectiveness` | 4 |

The result includes raw values, effective weights, weighted contributions, evidence, and predictable handling of missing data. The UI shows it as internal priority (0–100), separate from CVSS and EPSS.

**As built:**

- The formula exists in shared (`calculatePriority`), in the server compatibility copy, and in the browser (`packages/web/src/lib/priority.ts`). The browser recomputes each score from the server's factor values with the weights stored in the browser.
- Missing values contribute 0. A record without a recorded control counts as fully uncontrolled (factor 1).
- The result carries the label "Internal priority — not CVSS or EPSS". The dossier says "Product score, separate from CVSS and EPSS" and lists per-factor points, normalized weights, and evidence text. Each grave shows "Priority NN/100" next to its CVSS and EPSS values.
- Category thresholds differ by package (gap G2). Shared uses 25/50/75 (`LOW`, `MODERATE`, `HIGH`, `CRITICAL`). The server and web use 35/60/80 with different names (server `URGENT`, web `IMMEDIATE` for the top band).
- The Settings page stores weights (0–1000 each) in browser localStorage (`zdc.settings.v1`) and also sends them with `PATCH /api/settings`, which writes a `settings.updated` audit event. The UI never reads the server copy back, so the two copies can diverge. The server uses its own copy for API priority and the AI context.
- The API rejects all-zero weights with 400. The browser accepts them, shows a notice, and every score becomes 0.

## Deterministic simulation

The simulator accepts only local records or synthetic environments. It advances in daily steps and compares a baseline patch delay with a selected defensive strategy:

```text
dailyExposure = priority × exposureModifier × controlModifier × unpatchedModifier × systems
```

Accumulated simulated exposure and business criticality produce an impact tier and estimated remediation time. Inputs include patch delay, internet exposure, business criticality, controls, and strategy. There is no random exploit event and no network action.

Identical validated input must produce byte-equivalent semantic output, apart from envelope metadata that is explicitly excluded or supplied through a fixed clock. Every result displays:

> Hypothetical simulation — not exploitation evidence.

**As built:**

- `simulateOutbreak` in `packages/shared/src/simulation.ts` runs the model. The server calls it through `domain.ts` and keeps an identical local copy. The web keeps a browser copy for the fallback and the static demo.
- The baseline is always standard patching after the entered delay. The horizon is the delay plus 7 days, at least 30 and at most 400.
- The label is a schema literal on every result. Server and web tests check determinism.
- Strategy semantics were fixed on 2026-12-01 (JST) (gap G1). Each UI option now has one meaning in API mode and in the browser:

| UI option | API value | Model profile |
|---|---|---|
| Accelerated patch | `ACCELERATED_PATCH` | Patch in half the delay, rounded up |
| Isolate, then patch (default) | `ISOLATE_THEN_PATCH` | Daily exposure cut to 20%, control effectiveness +0.15 (capped at 0.95, never below the strongest existing control), patch within a quarter of the delay and at most 3 days |
| Compensating control | `COMPENSATING_CONTROL` | Control effectiveness +0.3 (capped at 0.95, never below the strongest existing control), same delay |
| Risk acceptance | `RISK_ACCEPTANCE` | No change: the selected outcome is the baseline, 0% reduction |

- The API still accepts the legacy values `IMMEDIATE_PATCH`, `STAGED_PATCH`, `SEGMENTATION_FIRST`, and `MONITOR_ONLY`.
- The response carries the baseline and the selected outcome. "Estimated remediation" shows the selected strategy's days with the baseline days beside it. In the exposure chart the solid line is the selected strategy's own trajectory and the dashed line is the baseline. A screen-reader table repeats the data.
- The UI simplifies the inputs. It sends a fixed scenario priority of 82, treats any internet exposure above 0% as internet-facing, and sends the compensating-control slider as one control. The browser fallback translates the inputs the same way.

## Primary flows

### Offline startup

**Design:**

1. Server reads local configuration; live feeds default to disabled.
2. Repository opens a local SQLite database and applies versioned migrations.
3. Synthetic seed records, when requested, are generated deterministically and labeled.
4. Web client requests health, settings, dashboard, and a paginated cemetery view.
5. Missing cache or network access does not block local workflows.

**As built:**

1. `loadConfig` reads environment variables only. It does not load `.env`. `ENABLE_LIVE_FEEDS` defaults to `false`. A `HOST` other than `127.0.0.1`, `::1`, or `localhost` without `ZDC_API_TOKEN` stops startup.
2. `openDatabase` creates the data directory with mode 0700 if it is missing. It enables foreign keys, WAL mode, and a 5-second busy timeout, then runs an idempotent `CREATE TABLE IF NOT EXISTS` script. It inserts default settings and four source-health rows with status `NEVER`. No versioned migrations run.
3. With `NODE_ENV=development` (the default) or `SEED_DEMO_DATA=true`, an empty database is seeded with 500 synthetic vulnerabilities, 50 synthetic assets, 500 assignments, 20 remediation tasks, and about 1,070 audit events with actor `synthetic-seed`.
4. The web client checks `GET /api/health` and loads `GET /api/vulnerabilities?pageSize=48`, the first page only. Other workspaces load up to 200 assets, remediation tasks, or audit events. Settings come from localStorage, not from the API. The client does not call `GET /api/dashboard`; page metrics are computed from the loaded records.
5. Without an answer from the API, the client switches to browser fallback mode. No workflow waits for a feed or the cache.

### Opt-in intelligence refresh

The original design sequence:

```mermaid
sequenceDiagram
  actor User
  participant Web
  participant API
  participant Registry
  participant Source
  participant Cache
  participant DB

  User->>Web: Request refresh
  Web->>API: POST /api/intelligence/refresh
  API->>API: Validate feed opt-in and request
  API->>Registry: Refresh selected sources
  Registry->>Cache: Check freshness
  Registry->>Source: Bounded HTTPS request
  Source-->>Registry: Untrusted response
  Registry->>Registry: Size check + schema validation + normalize
  Registry->>Cache: Store expiry + SHA-256 digest
  Registry->>DB: Merge facts and provenance
  Registry-->>API: Per-source health, never a blanket success
  API-->>Web: Result with timestamps and safe errors
```

The as-built sequence:

```mermaid
sequenceDiagram
  actor User
  participant Web
  participant API
  participant Service as IntelligenceService
  participant Client as BoundedFetchClient
  participant Source
  participant DB as SQLite records, source_cache, audit

  User->>Web: Refresh sources, enabled only when the setting is on
  Web->>API: POST /api/intelligence/refresh with all four sources
  API->>API: Zod-validate body, rate limit 4 per 10 minutes
  API->>Service: refresh(sources)
  alt ENABLE_LIVE_FEEDS is false or the in-app setting is off
    Service->>DB: Mark each selected source DISABLED, no network call
  else both gates open
    Service->>Client: Adapter requests for up to 100 stored CVE IDs, 25 for NVD and OSV, or the whole KEV catalog
    Client->>DB: Read cache, verify SHA-256 digest and 7-day age cap
    Client->>Source: HTTPS to an allowlisted host, redirects refused
    Source-->>Client: Untrusted response, streamed size cap, UTF-8 JSON only
    Client->>DB: Store payload, digest, and expiry in source_cache
    Client-->>Service: Payload marked LIVE, CACHE, or STALE_CACHE
    Service->>Service: Adapter Zod schema and normalization
    Service->>DB: Merge each record in its own transaction with an audit event
    Service->>DB: Source health and an intelligence.refreshed audit event
  end
  Service-->>API: Per-source outcomes
  API-->>Web: 200 with FRESH, CACHED, STALE, ERROR, or DISABLED per source
```

A source failure becomes a source-health result. It must not erase valid cached facts or stop unrelated local workflows.

**As built:**

- A failure becomes an `ERROR` health entry with a safe message and keeps the last successful retrieval time. Stored facts stay.
- The raw payload is cached before the adapter validates it. An invalid payload keeps failing from the cache until it expires.
- There is no overlap lock. Refreshes from the UI, the API, and the CLI can run at the same time. The UI's 2-second request timeout can report a failure while the server keeps refreshing.
- The CLI is `npm run refresh --workspace @zdc/server`. It takes no arguments and exits with code 1 on error. No `intelligence:refresh` script exists.
- On the seeded demo database, a refresh merges the whole real CISA KEV catalog next to the synthetic records. NVD, EPSS, and OSV find no real records for the 2099 IDs. Use a separate `DATABASE_PATH` for real data.
- The adapters have never been run against the real sources. Tests use parser fixtures and a mocked failing network.

### Audited mutation

**Design:**

1. Route validates body, parameters, and output schema.
2. Application service authorizes the transition and invokes shared domain rules.
3. Repository executes parameterized statements in a transaction.
4. Mutation and scrubbed audit event commit atomically.
5. Response returns the updated entity and correlation ID; it never returns secrets.

**As built:**

1. Each route parses parameters, query, and body with strict Zod schemas (400 `VALIDATION_ERROR` on failure) and validates its response before sending it.
2. The repository applies the transition table (409 `CONFLICT`), the verification-evidence rule (400), and the import evidence guards. There is no authorization step. The audit actor comes from the unauthenticated `x-actor` header, default `local-user`.
3. Statements use better-sqlite3 prepared statements with bound parameters inside a transaction.
4. For vulnerability, asset, assignment, remediation, and settings changes, the change and its scrubbed audit event commit in the same transaction. A JSON import batch is not one transaction: each record commits on its own.
5. Every response carries an `x-correlation-id` header and `cache-control: no-store`. No route returns secrets.

### AI analysis

**Design:**

1. User chooses explanation mode and a vulnerability.
2. Server builds validated, minimal grounded context.
3. Untrusted descriptions are clearly delimited as quoted source data.
4. With `AI_PROVIDER=none`, the deterministic provider produces a local template response.
5. An explicitly configured external provider receives fixed defensive instructions and no tool access.
6. Post-processing attaches available citations, identifies missing evidence, and rejects attack automation.

**As built:**

1. The AI Gravedigger offers Analyst, Executive, Remediation, and Evidence modes. The client maps them to the API's audience (`ANALYST`, `EXECUTIVE`) and format (`EXPLANATION`, `CHECKLIST`, `EXECUTIVE_SUMMARY`). Analyst and Evidence both use `EXPLANATION`.
2. The server loads the record, its assignments, and an internal priority computed with the server's stored weights.
3. The `deterministic-local` provider answers by default. `AI_PROVIDER=none` and `local` behave the same. It treats stored text as quoted data and cites provenance with retrieval times. Without a KEV flag or confirmed evidence it states: "Known exploitation is not established by the available record. CVSS and EPSS do not establish exploitation."
4. The only external provider is OpenAI. It answers only when `AI_PROVIDER=openai`, `AI_API_KEY` is set, and the request sets `allowExternal: true`. It receives a fixed defensive system instruction and a pseudonymized prompt: assets appear as `asset-N`; names, owners, notes, vendor, product, summary, and description are left out; `<` and `>` are escaped; block markers are stripped. It has no tools and runs at temperature 0. Anthropic is not implemented.
5. Attack-automation requests are refused by the local provider and never sent out. Any external failure falls back to the local provider. The `provider` field names the provider that answered.
6. For external answers, post-processing is limited to shape validation and citations taken from local provenance. The answer text itself is not checked.
7. The web client never sends `allowExternal`, so the UI always gets `deterministic-local`. When the API is unreachable, a browser-side deterministic generator answers. No external AI call was made in this project.

## API and persistence boundaries

**Design:**

- JSON REST routes use `/api/<resource>` and validate path, query, body, and response data.
- SQLite access occurs only through typed repositories and parameter binding.
- Audit records are append-only through the application API.
- Export supports bounded JSON and CSV. Cells beginning with `=`, `+`, `-`, or `@` are neutralized before CSV serialization.
- Cache entries retain source, retrieval time, expiry, and SHA-256 digest.
- The database and caches remain under ignored local data paths.

**As built:**

- Zod schemas validate every route's input and output. They are defined in the server (`src/domain.ts`, `src/routes/output-schemas.ts`, `src/ai/types.ts`), not taken from `@zdc/shared`.
- There are no `DELETE` routes, and no endpoints for asset updates, asset-to-vulnerability assignment, or control edits. The Asset Inventory "Assign" and "Record control" actions are browser-session previews that are not persisted.
- Filters use fixed SQL fragments with bound values, `LIKE` wildcards are escaped, and the sort order is fixed in code (`is_kev DESC, cvss DESC, id ASC`).
- Audit records are append-only by API surface only: no route updates or deletes them, and no database trigger protects them.
- `GET /api/reports/:format` exports one section (audit, vulnerabilities, assets, or remediations) as JSON or CSV. It refuses more than 2,000 rows (413 `REPORT_TOO_LARGE`), omits owners, notes, evidence text, and audit detail, and writes a `report.exported` audit event. Server CSV has a UTF-8 BOM, CRLF line endings, every cell quoted, and NUL characters removed. A cell whose first character after leading whitespace or control characters is `=`, `+`, `-`, or `@` gets a leading apostrophe. The Reports page also builds `zdc-audit.csv` and `zdc-report.json` in the browser.
- The cache verifies each entry's SHA-256 digest on read and ignores entries older than 7 days.
- The database is `packages/server/data/zero-day-cemetery.sqlite` with its `-wal` and `-shm` files. Git ignores these files. `DATABASE_PATH` overrides the location.
- `GET /documentation` returns OpenAPI JSON with paths, tags, and summaries, without request or response body schemas. Swagger UI was removed because of a vulnerable dependency.

See the [API reference](api.md) for every route.

## Security and operational controls

The server design includes security headers, a strict Content Security Policy, CORS allowlisting, global and sensitive-route rate limits, small request bodies, HTTPS-only source allowlists, bounded response reads, timeouts, bounded exponential backoff, safe error envelopes, correlation IDs, and secret redaction.

**As built:**

- Helmet on every API response: CSP `default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`, CORP `same-origin`, and `nosniff`. The UI served by Vite, `vite preview`, or GitHub Pages does not get these headers, and the bundle has no CSP meta tag.
- CORS: exact origin allowlist from `CORS_ORIGINS`, no credentials, methods GET, POST, PATCH, and OPTIONS, headers `content-type` and `x-actor`. Requests without an `Origin` header are allowed.
- Rate limits: 240 requests per minute per IP globally (`ban: 3`); import 20 per minute, prioritize 120, simulations 60, AI 30, and refresh 4 per 10 minutes.
- Request bodies: 1 MiB by default (413 `PAYLOAD_TOO_LARGE`); unsupported content types get 415.
- Outbound requests: HTTPS only to five fixed hosts, redirects refused, per-attempt timeouts, streamed response caps, up to 3 attempts with backoff, per-source spacing, and a digest-checked cache.
- Errors: envelope `{"error":{"code","message","correlationId","details?"}}` without stack traces. Secret-like keys are scrubbed from details, and request logs redact credentials. Some non-application 4xx errors, such as malformed JSON, come back as 500 `INTERNAL_ERROR`.
- Binding: loopback by default. A non-loopback `HOST` requires `ZDC_API_TOKEN`, which then gates every route with a bearer token. The bundled UI never sends the token, and CORS does not allow the `Authorization` header, so token mode is API-only.
- The server does not check the `Host` header.

Automated tests cover the import evidence guards, strict bodies, minimized reports, CSV neutralization, the token check, safe errors, and AI refusals. Headers, CORS, rate limits, and body limits have no automated test. For the bounded fetch client, only the contained failure path is tested; the allowlist, redirect, size, retry, and cache checks are not. See [Threat model](threat-model.md), [Security limitations](security-limitations.md), and [Testing report](testing-report.md).

## Accessibility and performance

**Design:**

- Semantic landmarks and a skip link.
- Gravestones implemented as real buttons with visible keyboard focus.
- Exact text for all encoded values; color is never the only signal.
- Table/list access remains available regardless of animation support.
- `prefers-reduced-motion` disables fog drift, pulses, and layout transitions.
- User settings can disable motion and comedy independently.
- Default cemetery page size is 48, with pagination or virtualization for larger sets.
- Mobile touch targets are at least 44 by 44 CSS pixels.
- Cached client queries avoid redundant API calls.

The target is WCAG 2.2 AA.

**As built:**

- Landmarks: `aside`, a `nav` named "Primary navigation", `header`, `main#main-content`, and `footer`. The skip link "Skip to main content" moves focus to main and stays on the current page (fixed on 2026-12-01 (JST)).
- Graves are buttons with descriptive `aria-label`s and `focus-visible` styles. Arrow keys, Home, and End move between graves. Enter or Space opens the "Evidence dossier" dialog, which traps focus; Escape closes it and returns focus to the grave.
- Each grave states CVSS, EPSS, KEV, official state, evidence, exposure, remediation, asset count, and priority in text. State ornaments and other decoration are `aria-hidden`.
- **Deviation:** the cemetery has no list or table alternative view. The Asset Inventory is a table, and the simulator chart has a screen-reader table.
- Reduced motion follows the "Reduce motion" setting or the OS preference, and decoration stops under it. "Ghost commentary" can be switched off separately; the operational summary stays.
- **Deviation:** there is no pagination UI and no virtualization. The UI loads the first 48 records (by KEV flag, then CVSS, then ID) and sorts them in the browser. CVE search and filters apply only to those records.
- Most buttons and inputs have a minimum height of 2.75rem, which is 44 CSS pixels at the default font size. This was not checked on devices.
- TanStack Query caches client queries.
- At the final gate the web bundle was about 465 kB of JavaScript (about 141 kB gzip).
- Conformance has not been tested. Axe and the two Playwright smoke tests were not run, and no manual keyboard, screen-reader, zoom, contrast, or mobile review was done.

## Deployment model

**Design:** the primary deployment is single-user or trusted-team local hosting:

- browser client on a configured local origin;
- API bound to an explicitly selected interface and port;
- local SQLite database and source cache;
- live feeds off by default; and
- external AI off by default.

**As built:** there are two deployments.

### Local application

- `npm run dev` builds `@zdc/shared` (its `predev` step), then starts the API with `tsx watch` on `http://127.0.0.1:8787` and the Vite dev server on `http://localhost:5173`. Vite proxies `/api` to `http://localhost:8787`, or to `ZDC_API_PROXY` when set. The root script uses `&`, so it needs a POSIX shell.
- `npm run build` builds shared, then server, then web. `npm start --workspace @zdc/server` runs the compiled API and builds nothing itself, so run `npm run build` first. Fastify does not serve the web bundle, so `packages/web/dist` needs its own static server, for example `npm run preview --workspace @zdc/web` on port 4173. Proxy behavior in preview was not verified.
- Configuration comes from environment variables. `.env` is not loaded automatically.
- To reset the demo, stop the server, delete `packages/server/data/zero-day-cemetery.sqlite*`, and start again.
- For real data, use a separate `DATABASE_PATH` with `NODE_ENV=production` and `SEED_DEMO_DATA=false`.

### Hosted static demo

- Live demo: https://hy3yh.github.io/zero-day-cemetery/, published from the public repository https://github.com/HY3YH/zero-day-cemetery.
- Build: `VITE_STATIC_DEMO=true npm run build --workspace @zdc/web -- --base=/zero-day-cemetery/`, served from the `gh-pages` branch. Routes are hash routes such as `#/cemetery`.
- The client makes no network request. There is no API, database, feed, or AI provider. The sidebar shows "STATIC BROWSER DEMO", and the banner says "Hosted demo: synthetic data only".
- It shows the 48 browser-generated synthetic records (`CVE-2099-12000` to `CVE-2099-12047`).
- **Browser sandbox.** Whenever the API is not connected (the hosted demo and the browser fallback), remediation transitions and task creation run in browser memory with the server's rules. `VERIFIED` and `FAILED` need at least 5 characters of evidence. The notice says "Changes stay in this browser tab and reset on reload. Nothing is saved to a server." The cemetery then shows the resulting Reopened or Remediated state.
- GitHub Pages serves the bundle without the API's security headers.

Multi-tenant identity, internet-facing hardening, centralized authorization, high availability, and distributed locking are outside the current design. Do not expose the API to an untrusted network without adding those controls.

## Current implementation status

### What exists

- **`@zdc/shared`** (`packages/shared`): Zod schemas, CVE validation, official-state derivation, the remediation state machine, priority scoring, the deterministic simulation, a synthetic generator, ghost commentary, and a deterministic AI fallback. Zod is its only dependency, and it does no I/O.
- **`@zdc/server`** (`packages/server`): the Fastify 5 API, the better-sqlite3 13 repository, adapters for NVD, CISA KEV, FIRST EPSS, and OSV behind a bounded fetch client, the refresh CLI, the AI service with `deterministic-local` and optional OpenAI providers, and the synthetic seed.
- **`@zdc/web`** (`packages/web`): React 18, Vite 8, Tailwind CSS 3, Framer Motion 11, and TanStack Query 5. It has eight hash-routed workspaces: Cemetery Overview, Threat Intelligence, Zombie Outbreak Simulator, AI Gravedigger, Patch Necromancer, Asset Inventory, Reports, and Settings. It also contains the browser fallback, the browser sandbox, and the static demo build.
- **Deployment:** the local application and the hosted static demo described in [Deployment model](#deployment-model).
- **Kiro project files** in `.kiro/`: steering, the spec, hooks, and a custom agent. See [Kiro development evidence](kiro-development-evidence.md).

### Verification status

- Final gate, 2026-12-02 (01:06 JST), on macOS with Node.js v24.21.0 and npm 11.19.0: `npm run build` exited 0, `npm test` passed 242 tests in 26 files with 0 failures (shared 142 in 10 files, server 39 in 6, web 61 in 10), `npm audit` found 0 vulnerabilities, and the secret guard (`node scripts/secret-guard.mjs --all`) reported no findings. The [Testing report](testing-report.md) has the details.
- The demo path ran in headless Chromium against the real API on a fresh seed.
- Not executed: the Playwright smoke specs, axe, manual keyboard, screen-reader, zoom, contrast, and mobile review, live feed requests, external AI requests, a clean-clone `npm ci`, and runs on Windows or Linux. No CI runs on GitHub.

### Fixed on 2026-12-01 (JST)

The code fixes below have regression tests. The last four items are repository hygiene.

- **G1:** simulator strategies have one meaning in API and browser modes. See [Deterministic simulation](#deterministic-simulation).
- **G4:** `GET /api/assets` returns `vulnerabilityIds`, so Asset Inventory shows relationships in connected mode.
- Patch Necromancer and Asset Inventory replace the initial browser-fallback data once the API answers. Before, a first visit kept demo tasks while connected, and transitions targeted IDs that do not exist on the server.
- Page badges no longer say "Live source" for synthetic local data.
- Sources that were never retrieved show "Never retrieved" instead of a placeholder time.
- The skip link moves focus to main without routing back to the cemetery.
- Closing a task after a failed verification needs new evidence in that request. Before, the stored failure text passed the evidence check and the record became `REMEDIATED`.
- The control-based simulator strategies (Compensating control, Isolate, then patch) never weaken a stronger existing control. Before, their 0.95 cap lowered it.
- `.gitignore` ignores `*.sqlite-wal` and `*.sqlite-shm`, and `.env.example` matches the real configuration.
- An MIT `LICENSE` file was added.
- `npm run dev`, `npm run dev:server`, and `npm run seed` build `@zdc/shared` first (`predev`, `predev:server`, `preseed`).
- `engines.node` is `>=22.12.0` in the root, shared, and server `package.json` files.

### Also changed on 2026-12-01 (JST)

- Synthetic CVE IDs moved to the fictional year 2099 ([ADR-013](decisions.md#adr-013-synthetic-cve-ids-use-the-fictional-year-2099)).
- Cemetery Overview gained tombstone-shaped graves with `aria-hidden` state ornaments, a "Priority NN/100" badge, the legend "How to read a grave", a "Sort graves by" control (Internal priority, CVSS score, EPSS probability, Newest published), "Quick filters" (Known exploited, Reopened, Awaiting verification, Internet-exposed, Missing data), and a dismissible "Three things to try" card.
- The hosted static demo and the browser sandbox were added.
- Readability and theme changes: larger small text, higher-contrast secondary text, human-readable audit details, and a night-purple palette. Decoration is `aria-hidden` and stops under reduced motion.
- In connected mode the fictional presentation for Remediation In Progress reads "Gravedigger at work". A ghost line about a "toxic green" marker was replaced, so the theme text no longer contradicts the ornament legend.
- Kiro additions: fast-check property tests with a fixed seed, the `evidence-integrity-reviewer` custom agent, and the `secret-guard-before-publish` hook.

### Known gaps

- **G2:** priority category thresholds differ: shared 25/50/75, server and web 35/60/80.
- **G3:** the server compatibility layer erases shared types, and server priority usually runs its own copy.
- The web package does not depend on `@zdc/shared` and repeats the domain rules it needs. Web tests pin some expected results, such as the simulator outcomes, but no compile-time link prevents drift.
- No pagination UI: the UI loads the first 48 records, and CVE search covers only those. The cemetery has no list or table alternative view.
- Asset assignment and control edits are browser-session previews. There are no API endpoints for them.
- No schema migrations; the `schema_migrations` table is unused.
- The JSON import batch is not one transaction.
- A same-status remediation update, such as a notes-only edit, returns 409.
- Some non-application 4xx errors, such as malformed JSON, return 500 `INTERNAL_ERROR`.
- Token mode is API-only; with a token set, the UI falls back to browser demo data.
- External AI is not reachable from the UI, and Anthropic is not implemented.
- The audit actor is the unauthenticated `x-actor` header, and the import `sourceName` is free text.
- A live refresh on the demo database merges the real KEV catalog next to synthetic records. Refreshes have no overlap lock.
- The CSP covers API responses only.
- Audit records are append-only by API surface only, with no database trigger.
- The browser and server copies of the scoring weights can diverge.
- The Playwright smoke specs and axe were not run, and no manual accessibility review was done.

[Security limitations](security-limitations.md) lists the security consequences of these gaps.
