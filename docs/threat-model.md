# Threat Model

## Status and scope

**Status: as-built threat model, 2026-12-01 (JST).** It replaces the design-time model written before implementation. Each threat row names the control present in the code and the residual risk. Where the original design called for a control that was not built, the residual-risk column says so. Threats T26 to T36 were found while building and reviewing the application. Executed checks and their results are in the [Testing report](testing-report.md). [Security limitations](security-limitations.md) has the detailed caveats.

The model covers:

- browser-to-API interaction;
- local SQLite persistence and source cache;
- JSON import and report export (there is no CSV import or file upload);
- NVD, CISA KEV, FIRST EPSS, and OSV adapters, including the refresh CLI;
- deterministic and optional external AI providers;
- synthetic data generation;
- scoring, simulation, remediation, settings, and audit workflows;
- the hosted static demo on GitHub Pages and the browser sandbox; and
- publishing the public repository.

It excludes host compromise, physical access, enterprise identity systems, internet-scale multi-tenant hosting, active scanning, exploit execution, and malware analysis.

## Safety boundary

Zero-Day Cemetery performs defensive record processing only. It must never scan or probe a target, execute exploit code, deploy a payload, validate exploitability against a host, or represent simulated exposure as a breach. Asset records are entered or imported; they are not discovered.

**As built:** outbound requests go only to five fixed HTTPS hosts. No route accepts a URL to fetch. The simulator is arithmetic over a synthetic scenario. In the API, assets come only from the seed or `POST /api/assets`.

The following distinctions are security invariants:

- **Official evidence** is sourced and timestamped. `KNOWN_EXPLOITED` requires CISA KEV membership or explicit confirmed evidence.
- **Fictional presentation** is decorative or hypothetical and is labeled as fictional or hypothetical.
- **Synthetic records** carry `provenance: "synthetic-seed"` and are never described as verified intelligence.
- **Internal priority** is a local 0–100 ranking and is never displayed as CVSS, EPSS, or an official score.

**As built:** T11 to T14 and T30 describe how the code enforces these invariants. In the seeded database the KEV flags are synthetic KEV flags, not CISA KEV membership. The UI labels them "Synthetic KEV scenario only".

## Assets to protect

| Asset | Why it matters |
|---|---|
| Vulnerability evidence and provenance | Incorrect or forged facts can distort remediation decisions |
| Asset inventory and business context | May reveal internet exposure, criticality, ownership, and defensive controls |
| Remediation notes and verification evidence | May contain sensitive operational details |
| Scoring weights and settings | Tampering can silently reorder work |
| Audit history | Supports accountability and incident review |
| API and source credentials | Exposure could create cost, quota, or data-access risk |
| SQLite database and cache | Hold the local system of record and external payloads |
| Availability of local workflows | Analysts must continue when feeds or AI fail |
| Evidence/presentation boundary | Confusion can turn a theme into a false security claim |
| Separation of synthetic and real data | Real feed data merged into the synthetic demo database blurs what is evidence |
| Public repository and hosted demo bundle | Anything committed or bundled is public, including a mistakenly committed secret or local path |

## Actors

- **Authorized local analyst:** uses normal workflows and may make mistakes.
- **Authorized remediation owner:** updates task and verification state.
- **Malicious web origin or local process:** attempts API requests against a local server.
- **Malicious importer:** supplies crafted JSON, spreadsheet formulas, oversized values, duplicate IDs, invalid encodings, or false source names.
- **Compromised or malformed upstream source:** returns deceptive text, schema drift, redirects, large responses, or stale values.
- **Prompt-injection author:** embeds instructions in a vulnerability description or remediation note.
- **External AI provider:** receives configured context and may fail, retain data, or return unsafe/unsupported claims.
- **Local host administrator or attacker:** can read or alter application files; outside the application's full control.
- **Public visitor of the hosted demo:** sees only synthetic data and can change only the in-memory browser sandbox.
- **Maintainer or Kiro agent publishing the repository:** can commit a secret or a local path by mistake.

## Trust boundaries

```mermaid
flowchart LR
  subgraph UntrustedClient[Untrusted client inputs]
    Browser[Browser forms and query strings]
    Import[JSON import]
    Actor[x-actor header]
  end

  subgraph Public[Public static hosting]
    Pages[GitHub Pages demo bundle]
  end

  subgraph LocalApp[Local application trust zone]
    API[Fastify validation boundary]
    CLI[Refresh CLI]
    Services[Repository, domain rules, services]
    DB[(SQLite)]
    Cache[(source_cache)]
    LocalAI[deterministic-local provider]
  end

  subgraph External[External trust zone]
    Feeds[NVD / CISA KEV / EPSS / OSV]
    LLM[Optional OpenAI provider]
  end

  Browser --> API
  Import --> API
  Actor --> API
  Pages -. serves static files, no requests .-> Browser
  API --> Services
  CLI --> Services
  Services --> DB
  Services --> Cache
  Services --> LocalAI
  Feeds -->|untrusted bounded HTTPS response| Services
  Services -->|pseudonymized opt-in context| LLM
  LLM -->|untrusted generated response| Services
```

Validation occurs at every arrow crossing into the local application. Data already stored in the database remains untrusted for rendering and AI prompting because it may have originated outside the trust zone.

**As built:**

- Strict Zod schemas validate every route's parameters, query, and body, and every response is validated before it is sent.
- Feed payloads are validated by a Zod schema per adapter, but only after the raw payload is cached.
- External AI output is validated for shape only.
- The CLI enters below the HTTP layer and uses the same adapters, gates, and repository.
- The `x-actor` header is trimmed and bounded to 1–160 characters but not authenticated.
- The hosted demo bundle makes no request to any server.

## Abuse cases and controls

| ID | Threat / abuse case | Impact | As-built control | Residual risk |
|---|---|---|---|---|
| T01 | Crafted request bypasses domain rules | Invalid state, corrupt ranking or settings | Strict Zod schemas on params, query, and body for every route; responses validated before sending; transition table and evidence rule in the repository; import evidence guards. Tests: unknown fields and KEV/`CONFIRMED` forgery rejected (`security.test.ts`); 36-pair transition matrix and property tests in shared | Domain rules exist in three copies (shared, server, web; gaps G2 and G3) and can drift; logic flaws can remain; a same-status update returns 409 |
| T02 | SQL injection through filters, IDs, or notes | Read/write database data | Prepared statements with bound parameters throughout the repository; fixed SQL fragments for filters; `LIKE` wildcards escaped; sort order fixed in code, not user-selectable | No dedicated injection test; future query code can regress the control |
| T03 | Stored or reflected XSS from feed/import text | Browser code execution, data access | React text rendering; no `dangerouslySetInnerHTML` or `innerHTML` in `packages/web/src` (source search, 2026-12-01 (JST)); no Markdown or HTML renderer; provenance and citation links only for `https` URLs; source links are fixed constants with `rel="noreferrer"`; CSP on API responses | The UI itself has no CSP (T33); the import stores any URL in `sourceUrl`; no dedicated XSS rendering test; browser or dependency flaws remain possible |
| T04 | Oversized or deeply nested payload | Memory/CPU exhaustion | Body limit 1 MiB by default (413 `PAYLOAD_TOO_LARGE`); strict schemas with field length caps; import of 1–500 records with at most 200 asset IDs each; feed responses read as a stream and capped at 2,000,000 bytes by default; rate limits | No automated test for body limits; a report request loads every row into memory before applying its 2,000-row cap; local denial of service remains possible |
| T05 | CSV formula injection in export | Code/formula execution in spreadsheet context | Server CSV: UTF-8 BOM, CRLF, every cell quoted, NUL removed, leading apostrophe when the first character after whitespace or control characters is `=`, `+`, `-`, or `@`; the browser `zdc-audit.csv` applies the same neutralization. Test: `exports.test.ts` | Spreadsheet and locale quirks vary; the apostrophe changes the visible value; the browser audit CSV includes audit detail text |
| T06 | Executable or polyglot upload | Malware storage or execution | No file upload route and no CSV import; JSON bodies only (other content types get 415); imported records are parsed as data and never executed | Text fields can still carry socially engineered content |
| T07 | SSRF or redirect to internal service | Local network access, credential exposure | HTTPS-only exact allowlist of five hosts; credentials in URLs rejected; redirects refused (`redirect: 'error'`); adapter URLs built in code from validated CVE IDs; no route accepts a URL to fetch; an imported `sourceUrl` is never fetched | DNS answers are not pinned or checked against private ranges as designed; the allowlist and redirect refusal have no automated test; never run against the real hosts |
| T08 | Feed schema drift or malicious source payload | Incorrect evidence or application failure | Streamed size cap; UTF-8 JSON only; a Zod schema per adapter (for example at most 10,000 KEV entries); a failure becomes an `ERROR` health entry with a safe message; the stale cache is served when a source fails (`STALE_CACHE`). Tests: parser fixtures and malformed-payload rejection (`adapters.test.ts`); a failing network becomes `ERROR` (`api.test.ts`) | The raw payload is cached before validation, so a bad payload keeps failing until it expires; source fields overwrite stored values, including with `null`; an authoritative source can publish incorrect facts |
| T09 | Excessive feed requests | Quota exhaustion or upstream blocking | Per-source minimum spacing (NVD 650 ms, KEV 250 ms, EPSS 250 ms, OSV 150 ms); cache TTLs (NVD 6 h, KEV 6 h, EPSS 24 h, OSV 12 h); 3 attempts with 200 ms then 400 ms backoff and `Retry-After` honored up to 2 s; refresh route limited to 4 per 10 minutes; at most 25 IDs per NVD or OSV refresh and 100 for EPSS; optional NVD API key; no automatic schedule | No token bucket or jitter as designed; no overlap lock; the CLI has no rate limit; upstream usage rules were not re-checked against these rates |
| T10 | Stale cache presented as current | Poor prioritization decisions | Source health states `NEVER`, `FRESH`, `CACHED`, `STALE`, `ERROR`, and `DISABLED`; "Retrieved … UTC" or "Never retrieved" (fixed 2026-12-01 (JST)); cache digest checked on read; 7-day hard cap on cache age | Users may ignore freshness labels; timestamps come from the host clock |
| T11 | CVSS or EPSS treated as known exploitation | False operational claim | `KNOWN_EXPLOITED` only from the KEV flag or `CONFIRMED` evidence (shared and server); the import rejects `isKev: true` and `CONFIRMED`; NVD, EPSS, and OSV never set exploitation fields; UI notice "CVSS or EPSS alone never means known exploited."; the local AI states when exploitation is not established; the `evidence-integrity.json` Kiro hook restates the rule at session start, and the read-only `evidence-integrity-reviewer` agent reviews docs and UI copy. Tests: boundary tables, KEV × evidence truth table, property tests, adapter and import tests | `SUSPECTED` evidence can cite any text; notes are free text; KEV membership never reverts when CISA removes an entry |
| T12 | Synthetic data presented as live | False intelligence and demo deception | `synthetic-seed` provenance with `synthetic: true`; `syntheticRecords` in `/api/health`; sidebar labels (LOCAL SYNTHETIC DATA, BROWSER DEMO MODE, STATIC BROWSER DEMO), banners, "Synthetic demo" badges, "Synthetic KEV scenario only"; badges no longer say "Live source" for synthetic local data (fixed 2026-12-01 (JST)); IDs in the year 2099 (T30). Test: `connected-mode.test.tsx` checks the synthetic labels | A free-text import `sourceName` can make data look live (T27); screenshots and exports can detach records from their labels |
| T13 | Simulation interpreted as breach prediction | Misleading executive decision | "Hypothetical simulation — not exploitation evidence." is a schema literal on every result and a page notice; "Not compromised systems" wording; deterministic arithmetic with no random event; strategy semantics fixed on 2026-12-01 (JST) (gap G1). Tests: server and web simulation tests | Readers can still overgeneralize; the UI simplifies inputs (fixed scenario priority 82, any exposure above 0% counts as internet-facing) |
| T14 | Internal priority confused with CVSS/EPSS | Incorrect reporting or compliance use | Separate fields; label "Internal priority — not CVSS or EPSS"; dossier "Product score, separate from CVSS and EPSS"; each grave shows CVSS and EPSS next to "Priority NN/100"; server exports carry CVSS and EPSS but no internal priority | Category names and thresholds differ by package (G2); downstream consumers may rename fields; browser and server weights can diverge |
| T15 | Prompt injection in a CVE description | AI behavior redirected by untrusted text | The local provider treats stored text as quoted data (test: `ai-fallback.test.ts`); the external prompt carries only structured fields (no summary or description), escapes `<` and `>`, strips block markers from the data and the question, and uses a fixed defensive system instruction with no tools; attack-automation requests stay local | The external path was never exercised; the keyword filter can be bypassed by rephrasing; the user's question still reaches the model; external models do not guarantee instruction separation |
| T16 | AI response invents evidence or mitigation | Unsafe remediation or false claim | The local provider answers only from stored fields, cites provenance with retrieval times, and states missing exploitation evidence; external answers carry the provider name and citations from local provenance; no autonomous action | External answer text is not checked, and it carries no uncertainty list (the designed output guard was not built); generated text remains fallible and needs human review |
| T17 | External AI receives sensitive asset context | Privacy or contractual exposure | Off by default; needs `AI_PROVIDER=openai`, `AI_API_KEY`, and `allowExternal: true`; pseudonymized prompt (assets as `asset-N`; no names, owners, notes, vendor, product, summary, or description); the UI never sends `allowExternal` | Provider retention and jurisdiction vary; there is no in-UI warning, because the UI cannot request external AI today |
| T18 | Secret appears in client, log, error, or audit | Credential compromise | Secrets from environment variables only; `.env` not loaded automatically and ignored by Git; the NVD key is sent only to NVD and the OpenAI key only to `api.openai.com`; the web bundle reads only `VITE_API_BASE_URL` and `VITE_STATIC_DEMO`; Pino redaction of credential headers and secret-named fields; secret-like keys scrubbed from error and audit details; 5xx logs carry only the error name, code, and correlation ID. Test: errors carry no stack traces or secret-like values (`security.test.ts`) | Name-based redaction can miss unknown formats; no canary-secret test runs through every path |
| T19 | Malicious origin drives local API | Unauthorized mutation | Loopback bind by default; a non-loopback `HOST` requires `ZDC_API_TOKEN`; exact CORS allowlist without credentials; allowed request headers are `content-type` and `x-actor`, so JSON writes from unlisted origins fail the preflight | No authentication by default; requests without `Origin` are accepted; a cross-site page can still trigger a bodyless refresh `POST` or a report `GET` (not tested); no `Host` header check, so DNS rebinding is not addressed; CORS has no automated test |
| T20 | Brute-force or high-rate API use | Local denial of service | Global 240 requests per minute per IP (`ban: 3`); per-route limits (import 20/min, prioritize 120/min, simulations 60/min, AI 30/min, refresh 4 per 10 min); page-size caps (200, audit 500); 2,000-row report cap; simulation bounds (at most 500 systems and 365 days) | All local callers share one IP, so one busy client can use up the limit for the UI; reports have only the global limit; rate limits have no automated test |
| T21 | Audit event omitted or altered via API | Loss of accountability | Vulnerability, asset, assignment, remediation, and settings changes commit with their audit event in one transaction; no route updates or deletes audit rows; remediation events record previous and new status, the resulting official state, and whether evidence was recorded | The actor is unauthenticated (T26); there is no database-level protection (T34); import batches commit record by record (T28); a refresh blocked by a closed gate leaves no audit event; no cryptographic tamper proof |
| T22 | Race or duplicate refresh corrupts merge | Lost provenance or inconsistent facts | Provenance merged by source name and source record ID; each record merge commits in its own transaction; KEV membership and `CONFIRMED` evidence never revert | No overlap lock or idempotency key as designed, so the UI, the API, and the CLI can refresh at once; the UI's 2-second timeout can report a failure while the server keeps refreshing |
| T23 | Error details leak internals | Information disclosure | Envelope with code, message, correlation ID, and optional scrubbed details; no stack traces; `x-correlation-id` on every response. Test: `security.test.ts` | Some 4xx errors are reported as 500 (T31); local log readers may see operational details |
| T24 | Dependency or build compromise | Code execution or data theft | Lockfile committed; `npm audit` found 0 known vulnerabilities on 2026-12-01 (JST); the root `package.json` has an `allowScripts` list that names only `better-sqlite3` and `esbuild` for install scripts; Swagger UI removed because of a vulnerable dependency; small runtime dependency set | No SBOM; a clean-clone `npm ci` was not re-run; no CI; `npm run lint` is a placeholder; an audit is a point-in-time check |
| T25 | Remediation verification is falsely recorded | Incorrect `REMEDIATED` state | Transition table (409 on invalid moves); `VERIFIED` and `FAILED` need evidence (UI at least 5 characters; API new, non-empty text in the same request, otherwise 400 "New verification evidence is required for VERIFIED and FAILED statuses", so stored failure text cannot close a task; test in `api.test.ts`); `REMEDIATED` only when every assignment is remediated; audit event with actor, time, and `evidenceRecorded`. The API lifecycle, including the 400 and 409 cases, was exercised on 2026-12-01 (JST); see the testing report | No identity assurance or approval quorum; evidence is free text, is not stored in the audit event, and a later update overwrites it |

### Threats found during implementation

| ID | Threat / abuse case | Impact | As-built control | Residual risk |
|---|---|---|---|---|
| T26 | Audit actor spoofing through the unauthenticated `x-actor` header | False attribution in the audit trail | Header trimmed and bounded to 1–160 characters, default `local-user`; in token mode every caller becomes `authenticated-api-client`; system writes use `synthetic-seed`, `local-system`, or `intelligence:<SOURCE>` | Any caller can claim any name; there is no identity |
| T27 | Provenance spoofing through the free-text import `sourceName` | Imported data looks like NVD or CISA data, or real data looks synthetic | The import still cannot set KEV membership or `CONFIRMED` evidence; `synthetic: true` only for the name `synthetic-seed`; names limited to 1–80 characters; audit events record the provenance names | Any name is accepted, including `NVD` or `CISA KEV`; the UI shows a non-synthetic name as a live source, and any name containing "synthetic" as synthetic |
| T28 | Partial import from a non-transactional batch | Some records stored and others not, after an error response | The whole body is Zod-validated before any write; each record commits atomically with its audit event | A later failure, for example an unknown asset ID (404), returns an error while earlier records stay stored; there is no dry run |
| T29 | Live refresh on the demo database mixes real and synthetic data | Real KEV entries next to synthetic records; real provenance in a demo database; later refreshes query the real IDs first | Two gates keep feeds off by default; with 2099 IDs, NVD, EPSS, and OSV find no matching real records; the docs direct real data to a separate `DATABASE_PATH` with `NODE_ENV=production` and `SEED_DEMO_DATA=false` | The KEV adapter merges the whole catalog into whatever database is open; nothing blocks enabling feeds on the demo database |
| T30 | Synthetic IDs mistaken for real CVEs | A demo record read as a claim about a real vulnerability | Server seed `CVE-2099-10001` to `CVE-2099-10500` and browser records `CVE-2099-12000` to `CVE-2099-12047` ([ADR-013](decisions.md#adr-013-synthetic-cve-ids-use-the-fictional-year-2099)); synthetic labels wherever the records appear | 2099 is still a valid CVE format; the shared test generator still uses the years 2020–2026 (tests only) |
| T31 | Some 4xx errors returned as 500 | Misleading error class, noisy error logs, clients that retry | Safe envelope and correlation ID; no internal detail in the response | Malformed JSON and other framework 4xx errors, except 413, 415, and 429, come back as 500 `INTERNAL_ERROR` |
| T32 | Token mode unusable from the UI | An operator who sets `ZDC_API_TOKEN` sees browser demo data and may remove the token to make the UI work | The token gates every route with a constant-time comparison; the UI shows BROWSER DEMO MODE and the synthetic banner instead of failing silently | The bundled UI never sends the token, and CORS does not allow the `Authorization` header, so token mode is API-only; there is no TLS |
| T33 | CSP only on API responses | An XSS bug in the UI would run without CSP limits | React escaping, no raw HTML sinks, and `https`-only links (T03) | The Vite dev server, `vite preview`, and GitHub Pages serve the UI without CSP or the other Helmet headers; the bundle has no CSP meta tag |
| T34 | Audit history altered outside the API | Loss of accountability | Append-only by API surface: no route updates or deletes audit rows; the data directory is created with mode 0700; the database files are ignored by Git | No database trigger, hash chain, or external copy; anyone with write access to the file can change or delete history |
| T35 | Secrets or local data published in the public repository | Credential compromise, or exposure of local usernames and paths, for anyone who clones the repository or loads the Pages bundle | `.env` ignored and `.env.example` shipped with empty key fields; `scripts/secret-guard.mjs` scans every publishable file (tracked, staged, and untracked but not ignored) for AWS keys, private key blocks, GitHub tokens, OpenAI-style keys, Slack tokens, Google API keys, Stripe live keys, absolute home-directory paths, and any `.env` file other than `.env.example`, and prints only file, line, and rule; the Kiro PreToolUse hook `secret-guard-before-publish.json` runs it before `git commit`, `git push`, or `gh repo create` and blocks the command on a finding (exit 2); the Pages bundle holds no server code, database, or secrets | Pattern-based: no rule for NVD keys, `ZDC_API_TOKEN` values, or passwords; skips binaries and files over 2 MiB; reads the working tree, not staged contents or history; covers only shell commands that the Kiro agent runs, so a manual commit is checked only if someone runs `node scripts/secret-guard.mjs --all` first |
| T36 | Browser sandbox changes mistaken for saved work | A "Remediated" grave in the hosted demo or the browser fallback read as real progress | Notice "Browser sandbox" with "Changes stay in this browser tab and reset on reload. Nothing is saved to a server."; success notice "Sandbox change applied"; synthetic banners; the sandbox enforces the server's transition and evidence rules | Screenshots of sandbox states lose the notice; sandbox audit events exist only in the tab |

## STRIDE summary

| Category | Primary examples | As-built response and open gaps |
|---|---|---|
| Spoofing | Forged source identity, unauthenticated mutation, spoofed audit actor | Fixed adapter identities and HTTPS allowlist; the import cannot set KEV or `CONFIRMED`; loopback bind and a required token off loopback. Gaps: free-text `sourceName`, unauthenticated `x-actor`, no authentication by default |
| Tampering | Modified scores, tasks, source facts, audit | Zod validation, the transition table, transactions, and no audit update or delete route. Gaps: no database trigger, non-transactional import batch, direct file access |
| Repudiation | Owner denies a task transition | Audit event with actor, action, entity, time, and previous and new status. Gap: the actor is unauthenticated |
| Information disclosure | Secrets, asset context, AI payloads, logs, public repository | Environment-only secrets, redaction, safe errors, minimized exports, pseudonymized AI prompt, and the secret guard. Gaps: name-based redaction, no `Host` header check |
| Denial of service | Large imports, reports, queries, source responses | Body limit, field caps, rate limits, page-size caps, the 2,000-row report cap, response caps, and bounded retries. Gaps: reports load every row; all local callers share one IP |
| Elevation of privilege | Browser or injected content reaches server capability | React escaping, no raw HTML sinks, CSP on API responses, CORS allowlist, and no AI tools. Gaps: no CSP on the UI, no authentication |

## Source and provenance integrity

The design asked each normalized source record to retain:

- stable internal vulnerability ID;
- source name and source record ID;
- canonical source URL;
- time retrieved by Zero-Day Cemetery;
- upstream update/publication time when provided;
- parser/adapter version where practical;
- cache digest and expiry; and
- provenance class (`synthetic-seed`, cached external, or freshly retrieved external).

Conflicts are not silently collapsed into a single “truth.” The detail view must expose source records and timestamps. KEV membership may set exploitation evidence; EPSS and CVSS may influence prioritization but cannot do so.

**As built:**

- Each vulnerability stores a `provenance_json` array. An entry holds the source name, source record ID, optional source URL, retrieval time, optional upstream update time, and a `synthetic` flag. Entries are merged by source name and source record ID, newest first, up to 32.
- No parser or adapter version is stored. Cache digest and expiry are kept per request in `source_cache`, not per record.
- The provenance class is the `synthetic` flag, set for `synthetic-seed`, plus the source name. The UI shows a data badge per record.
- Field values are collapsed: a later source or import overwrites stored fields, including with `null`. The provenance list keeps every contributing source, and the dossier's "Provenance & retrieval" section shows them with timestamps.
- Only the CISA KEV adapter sets KEV membership and `CONFIRMED` evidence. EPSS and CVSS feed the internal priority only.

## AI-specific data flow

The original design flow:

```mermaid
sequenceDiagram
  participant User
  participant API
  participant Guard as Context builder
  participant Provider
  participant Post as Output guard

  User->>API: Choose record and response mode
  API->>Guard: Validated local record
  Guard->>Guard: Remove secrets, minimize assets, quote untrusted text
  Guard->>Provider: Fixed defensive instruction + grounded context
  Provider-->>Post: Untrusted response
  Post->>Post: Reject attack automation, attach citations and uncertainty
  Post-->>API: Displayable response + provider indicator
  API-->>User: Human-reviewable guidance, no autonomous action
```

The as-built flow:

```mermaid
sequenceDiagram
  participant User
  participant Web
  participant Service as AiService
  participant Local as deterministic-local
  participant OpenAI as Optional OpenAI provider

  User->>Web: Choose record and mode
  Web->>Service: POST /api/ai/analyze, never sets allowExternal
  Service->>Service: Load record, assignments, internal priority
  alt allowExternal, provider configured, no attack-automation request
    Service->>OpenAI: Fixed defensive instruction and pseudonymized SOURCE_DATA
    OpenAI-->>Service: Untrusted answer, shape-validated only
    Service->>Service: Attach citations from local provenance
  else default path, refusal, or any external failure
    Service->>Local: Grounded template answer or refusal
    Local-->>Service: Answer, uncertainty, citations
  end
  Service-->>Web: Response with provider name
  Web-->>User: Human-reviewable guidance, no autonomous action
```

The external provider cannot call tools, refresh feeds, mutate tasks, query arbitrary database rows, or send messages. The deterministic local provider is the default.

**As built:** the designed output guard exists only for the local provider, which refuses attack automation itself. An external answer is returned as generated after shape validation. The UI never reaches the external provider. When the API is unreachable, a browser-side deterministic generator answers instead. No external AI call was made in this project.

## Privacy considerations

The local database can contain asset names, owners, environments, controls, and remediation notes. The code sends no telemetry. A live refresh sends up to 25 stored CVE IDs to NVD and OSV and up to 100 to FIRST EPSS, along with network metadata. The KEV request downloads the catalog without sending IDs. An external AI provider would receive the pseudonymized context described above. Operators must review provider terms and organizational policy before enabling either feature.

Do not put credentials, customer data, exploit code, tokens, private hostnames, or incident secrets in notes or AI prompts. The design asked the application to warn users before external AI use and to show the active provider. **As built:** every AI response names its provider. There is no warning, because the UI cannot request external AI.

## Deployment assumptions

The design assumes a trusted local machine or trusted development network. It does not include authentication or fine-grained authorization. CORS is a browser control, not an identity system. Before binding beyond loopback or allowing multiple untrusted users, add authentication, role-based authorization, TLS termination, request forgery protection as applicable, database backup/encryption policy, audit retention, and operational monitoring.

**As built:**

- The API binds to `127.0.0.1` by default. A non-loopback `HOST` requires `ZDC_API_TOKEN`. That token is the only authentication, it is API-only, and the API speaks plain HTTP.
- Fastify serves only the API. The UI comes from the Vite dev server, `vite preview`, or another static server, none of which add the API's security headers.
- The hosted static demo (https://hy3yh.github.io/zero-day-cemetery/) is public. It contains only the compiled web bundle and 48 synthetic records, and it sends no request to any server. Its sandbox changes stay in the visitor's tab.

## Verification status

The design-time plan listed the evidence below. Status on 2026-12-01 (JST):

| Planned evidence | Status |
|---|---|
| Schema tests for malformed, unknown, oversized, deeply nested, and boundary inputs | Partial. Unknown fields and forged evidence are rejected (`security.test.ts`), validation errors are correlated (`api.test.ts`), and shared tests cover CVE, CVSS, and EPSS boundaries with property tests. No test for oversized or deeply nested bodies |
| SQL injection regression tests across filters and mutations | Not done. The code uses bound parameters only |
| Stored/reflected XSS rendering tests and a search proving no raw HTML sink | Search done: no raw HTML sink in `packages/web/src`. No rendering test |
| CSV neutralization tests for dangerous leading characters, whitespace, quotes, delimiters, and newlines | Done for formula prefixes, quoting, and NUL removal (`exports.test.ts`) |
| SSRF tests for schemes, hosts, redirects, DNS/private addresses, and size/time limits | Not done |
| Retry, rate-limit, and cache tests with a fake clock | Not done. Only the failure path with a mocked network is tested |
| Canary-secret tests across responses, logs, AI context, and audit detail | Partial. Error responses are checked for stack traces and secret-like values |
| Prompt-injection fixtures proving source text cannot alter provider instructions | Partial. The local provider and the shared ghost commentary are tested; the external prompt is not |
| Lifecycle and atomic-audit tests for all valid and invalid transitions | Partial. Shared tests cover all 36 status pairs, the API lifecycle with its 400 and 409 cases was exercised on 2026-12-01 (JST), and a server test requires new evidence to close a task after a failed verification. No failure-injection test for audit atomicity |
| Synthetic, official, and simulation label checks in UI and exports | Partial. Web tests check the synthetic labels, the simulator label, and the separation on each grave; server tests check report minimization |
| Clean dependency install, build, test, and audit outputs | Passed in the final gate on 2026-12-01 (15:21 JST): build exit 0, 239 tests in 25 files with 0 failures, `npm audit` 0 vulnerabilities, and no secret guard findings. A clean-clone `npm ci` was not re-run |
| Manual review of keyboard use, reduced motion, source freshness, and misleading claims | Not done. A read-only `evidence-integrity-reviewer` agent exists for docs and UI copy; it does not replace manual review |

Commands, counts, environment, and results of every executed check are in the [Testing report](testing-report.md).

## Residual risk and review triggers

Revisit this model when:

- authentication or remote access is added;
- a new feed, import type, AI provider, upload path, or outbound destination is introduced;
- arbitrary scheduling or background jobs are enabled;
- a new HTML rendering or markdown path is added;
- the database becomes shared or encrypted;
- audit records are used for compliance evidence;
- simulation/scoring formulas change;
- the UI starts sending `allowExternal`, or token mode gains a UI path;
- real feed data is loaded into a database that also holds synthetic records;
- the hosted demo gains a backend, an API call, or any input that leaves the browser; or
- migrations, a transactional import, or database-level audit protection are added.

Known limitations are collected in [Security limitations](security-limitations.md).
