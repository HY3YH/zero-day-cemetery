# Security Limitations and Deployment Guidance

This document lists the security controls in the code, what the automated tests cover, and the risks that remain. It describes the build verified on 2026-12-01 (JST).

## Current security posture

Zero-Day Cemetery is a local, single-user demo application. It runs on one machine, for one person, with synthetic data by default. Do not expose it to the internet or share one instance among users.

- **No authentication by default.** Any process that can reach the API can call every route.
- **Loopback by default.** The API binds to `127.0.0.1`. A `HOST` other than `127.0.0.1`, `::1`, or `localhost` requires `ZDC_API_TOKEN` (32–256 characters), or startup fails.
- **Token gate, API-only.** With a token set, every route except CORS preflight requires `Authorization: Bearer <token>` (compared in constant time) and returns 401 `UNAUTHORIZED` otherwise. The bundled UI never sends the token, and CORS does not allow the `Authorization` header, so in token mode the UI falls back to browser demo data. The API speaks plain HTTP; there is no TLS.
- **The public demo is static.** The GitHub Pages build (https://hy3yh.github.io/zero-day-cemetery/) contains only the compiled web bundle. It has no server code, database, feed adapters, external AI provider, or secrets, and it sends no API request. It shows the 48 synthetic browser records.

Controls present in the code:

| Area | As built | Automated test |
|---|---|---|
| Input validation | Zod schemas on every route's body, query, and params; strict bodies reject unknown fields; responses are validated before they are sent | Yes |
| Request size and type | Body limit 1 MiB by default (`REQUEST_BODY_LIMIT_BYTES`), answered with 413 `PAYLOAD_TOO_LARGE`; unsupported content types get 415 | No |
| Rate limits | 240 requests per minute per IP; per route: import 20/min, prioritize 120/min, simulations 60/min, AI 30/min, refresh 4 per 10 min | No |
| Response headers | Helmet with a CSP (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, and more), `nosniff`, and CORP `same-origin`; `cache-control: no-store` and `x-correlation-id` on every response | No |
| CORS | Exact origin allowlist from `CORS_ORIGINS`; no credentials; methods GET, POST, PATCH, OPTIONS; headers `content-type` and `x-actor` | No |
| SQL | Prepared statements with bound parameters throughout the repository layer | No dedicated test |
| Errors and logs | Error envelope with code, message, and correlation ID; no stack traces; secret-like keys redacted from details; log redaction | Error responses only |
| Evidence integrity | Generic imports cannot set KEV membership or `CONFIRMED` evidence | Yes |
| Exports | Minimized reports; CSV formula neutralization | Yes |
| API token | Bearer check when `ZDC_API_TOKEN` is set | Yes |
| AI | Deterministic local provider by default; local refusal of attack automation | Yes |
| Outbound requests | HTTPS host allowlist, refused redirects, timeouts, response caps, bounded retries | Parsers and the failure path only |
| Publishing | Secret guard script and Kiro hook (see [Publishing safeguards](#publishing-safeguards)) | No |

The tests for these controls are in `packages/server/tests/` (`security.test.ts`, `exports.test.ts`, `ai-fallback.test.ts`, `api.test.ts`, `adapters.test.ts`). The final gate on 2026-12-02 (01:06 JST) passed 242 automated tests in 26 files with 0 failures, `npm audit` reported 0 known vulnerabilities, and the secret guard (`node scripts/secret-guard.mjs --all`) reported no findings; the [Testing report](testing-report.md) has the details. No penetration test or external security review is recorded.

## Defensive-use boundary

Zero-Day Cemetery manages records and remediation decisions. It does not:

- scan hosts, networks, cloud accounts, repositories, or internet targets;
- test credentials or execute proof-of-concept code;
- exploit a vulnerability or establish persistence;
- collect live telemetry from assets;
- discover assets, packages, or versions automatically;
- detect incidents or confirm compromise;
- predict a future breach; or
- autonomously apply remediation.

Its only outbound requests are reads from four public threat-intelligence sources, off by default, and the optional OpenAI call, reachable through the API only. The simulator is arithmetic over a synthetic scenario, and every result says `Hypothetical simulation — not exploitation evidence.`

## Evidence and scoring limitations

### Known exploitation

`KNOWN_EXPLOITED` comes only from KEV membership or `CONFIRMED` evidence. For real data, only the fixed CISA KEV adapter sets either one. Generic imports that try are rejected, and tests cover both rejections. In the demo data, KEV flags are synthetic scenario flags, not CISA KEV membership.

- KEV membership and `CONFIRMED` evidence never revert in the database. A CVE that leaves the CISA catalog keeps its KEV flag.
- KEV membership is catalog evidence. It does not mean a particular local asset was targeted or compromised.
- CVSS expresses severity under its scoring model. EPSS is a dated, probability-oriented model output. Neither alone is exploitation evidence. Source errors, stale cache, and upstream corrections can affect conclusions.

### Internal priority

The internal 0–100 priority is a configurable local ranking, labeled "Internal priority — not CVSS or EPSS". It is not CVSS, EPSS, regulatory guidance, actuarial risk, or a guarantee that remediation order is optimal.

- Weights reflect local policy and can bias results.
- Missing values use deterministic defaults that can understate or overstate urgency.
- The highest assigned asset criticality and exposure stand in for more complex relationships.
- Compensating-control effectiveness is a user estimate, not measured efficacy.
- Category thresholds differ between packages: the shared library uses 25/50/75, while the server and UI use 35/60/80.
- A single score cannot capture every dependency, safety, mission, or change-risk constraint.

Review factor contributions and evidence gaps. Official metrics stay in separate fields.

### Synthetic records

Seeded and browser records carry `synthetic-seed` provenance, and the UI marks them in the sidebar, the banner, badges, and the evidence dossier. They are not verified intelligence, even though they use CVE-shaped identifiers and realistic values. Their IDs use the fictional year 2099, so they cannot be read as claims about real CVEs. Screenshots or exports can detach a record from its labels; keep the synthetic label next to the record when sharing.

## Authentication, authorization, and request origin

The API has no accounts, roles, sessions, or tenant isolation.

- The audit actor comes from the unauthenticated `x-actor` header (1–160 characters, default `local-user`). Any caller can claim any name. In token mode every caller becomes `authenticated-api-client`.
- `CORS_ORIGINS` controls which browser pages may read responses. It does not authenticate anyone, and requests without an `Origin` header, such as curl or scripts, are accepted.
- CORS hides responses from unlisted origins but does not stop the server from processing a request. JSON writes need a CORS preflight, which unlisted origins fail. A cross-site page may still trigger the routes that need no JSON body: a bodyless `POST /api/intelligence/refresh`, and `GET /api/reports/...`, which appends a `report.exported` audit event. This was not tested.
- The server does not check the `Host` header, so loopback binding alone does not stop a DNS-rebinding page in the user's browser. This was not tested either.
- `trustProxy` is off. Behind a reverse proxy, rate limits count every client as the proxy's IP.

Consequences:

- keep the API on loopback or a trusted interface;
- do not expose it directly to the internet;
- do not share it among mutually untrusted users;
- assume any process that can reach the API can call every route; and
- add tested identity, role authorization, TLS, and request-forgery controls before any remote or multi-user deployment.

## Local storage

- The database is one SQLite file at `DATABASE_PATH` (default `packages/server/data/zero-day-cemetery.sqlite`) in WAL mode, with `-wal` and `-shm` files beside it. A missing database directory is created with mode 0700. Existing directories keep their permissions, and the database files are created with the process's default permissions.
- There is no encryption at rest, field-level encryption, backup, retention policy, secure deletion, or schema migration (the `schema_migrations` table is unused).
- The browser keeps settings and weights in localStorage (`zdc.settings.v1`) and the dismissed first-visit card in `zdc.welcome.v1`. The browser sandbox lives in memory only.

Operating-system users or administrators with file access can read or alter:

- vulnerability and provenance records;
- asset names, ownership, exposure, and criticality;
- compensating controls;
- remediation notes and verification evidence;
- settings and scoring weights;
- the feed cache; and
- audit history.

Use restrictive file permissions, full-disk encryption where appropriate, protected backups, and a least-privileged account. Do not put secrets or unnecessary personal or customer data in notes.

## Audit limitations

The API writes an audit event for each change to vulnerabilities, assets, assignments, remediation tasks, and settings, and for each report export and enabled refresh: `vulnerability.created`, `vulnerability.updated`, `vulnerability.asset_assigned`, `asset.created`, `remediation.created`, `remediation.updated`, `settings.updated`, `report.exported`, and `intelligence.refreshed`. Vulnerability, asset, assignment, remediation, and settings changes commit in the same SQLite transaction as their audit event. Details pass a scrubber that redacts secret-like keys and caps string length. Remediation events record the previous and new status, the resulting official state, and whether evidence was recorded, but not the evidence text. Feed cache and source-health writes have no event of their own, so a refresh blocked by a gate leaves no audit trace.

- **Append-only by API surface only.** No route updates or deletes audit rows, but there is no database trigger, hash chain, or external copy. Anyone with write access to the database file can change or delete history.
- **Unauthenticated actor.** The actor is whatever the `x-actor` header says. System writes use `synthetic-seed`, `local-system`, or `intelligence:<SOURCE>`.
- **Volume.** Each `npm run seed` adds about 500 events, and a KEV merge adds one per catalog entry. The server's report export refuses more than 2,000 rows (413 `REPORT_TOO_LARGE`), and the Reports page loads only the latest 200 events.
- **Time.** Timestamps come from the host clock.

This audit trail is not a substitute for a regulated audit platform. Add protected external logging and real identity if audit evidence has legal or compliance weight.

## Feed and cache limitations

External feeds are optional, untrusted inputs. They can be unavailable, stale, malformed, corrected, or incomplete. HTTPS authenticates the endpoint, not the accuracy of each fact.

As built, the NVD, CISA KEV, FIRST EPSS, and OSV adapters are off by default, behind two gates, and go through a bounded fetch client: exact HTTPS host allowlist, refused redirects, per-attempt timeouts, streamed response caps, bounded retries, a SHA-256-checked cache with a 7-day cap, and per-source health. [Data sources](data-sources.md) has the details. They have never been run against the real sources; the tests use fixtures and a mocked network.

- **A live refresh on the demo database merges the real KEV catalog.** Real KEV records appear next to the synthetic ones, and later refreshes query those real IDs. For real data, use a separate `DATABASE_PATH` with `NODE_ENV=production` and `SEED_DEMO_DATA=false`; see [Installation](installation.md#live-threat-feeds).
- KEV membership and `CONFIRMED` evidence never revert, so catalog removals are not reflected.
- Source fields overwrite stored values, including with `null`. OSV writes the package ecosystem and name into vendor and product.
- The raw payload is cached before validation, so an invalid response keeps failing from the cache until it expires.
- The cache digest detects corruption, not tampering, and no feed signature is verified.
- One failed request fails the whole NVD or OSV source for that run.
- There is no overlap lock, so refreshes from the UI, the API, and the CLI can run at once. The UI's 2-second client timeout reports "Refresh was not performed" while a longer refresh continues on the server.
- No automated test covers allowlist rejection, redirect refusal, size caps, retries, the cache digest and age checks, or the stale fallback.
- Upstream usage rules can change, and they were not re-checked against the adapters' request rates.
- CISA KEV membership is not local incident evidence, NVD and CVSS do not establish exploitation, EPSS changes over time, and OSV matching depends on OSV holding a record under the CVE ID.
- A failed refresh is not an empty authoritative catalog. The source shows `ERROR` and keeps its last successful retrieval time.

## External AI limitations

The AI Gravedigger uses the `deterministic-local` provider by default: no key, no network. It cites stored provenance with retrieval times and says so when known exploitation is not established. An OpenAI provider answers only when all three hold: `AI_PROVIDER=openai`, `AI_API_KEY` is set, and the API request sets `allowExternal: true`. Anthropic is not implemented. The external provider was never called in this project.

- **Not reachable from the UI.** The web client never sends `allowExternal`, so the AI Gravedigger page always gets the local provider. This is by design for the demo. When the API is unreachable, and on the hosted demo, a browser-side deterministic generator answers instead.
- **What OpenAI would receive:** a fixed defensive system instruction and a pseudonymized prompt. Assets appear as `asset-N` with criticality, exposure, and control figures. Asset names, owners, notes, vendor, product, and the vulnerability summary and description are left out. In the source data block, `<` and `>` are escaped and block markers are stripped; markers are also stripped from the question. Temperature is 0, with at most 1,200 output tokens.
- **Refusals stay local.** A keyword filter refuses attack-automation requests in the local provider, and those requests are never sent out. A rephrased request can pass the filter; the system instruction is the second layer.
- **The output is not checked.** The external answer text is returned as generated; only the response shape is validated. It carries no uncertainty list. Citations come from local provenance, not from the model.
- **Transport:** a fixed URL (`https://api.openai.com/v1/chat/completions`), refused redirects, the external timeout, and a size limit that is checked only after the whole body is read. Any failure falls back to the local provider, and the `provider` field names the provider that answered.
- **Provider terms:** data sent to OpenAI is handled under OpenAI's terms, which may allow retention.

Never send credentials, exploit code, sensitive incident data, customer details, or unnecessary host identifiers. Require human review, and verify remediation against trusted vendor guidance. An AI response never changes official evidence or task state.

## Prompt injection and untrusted text

CVE descriptions, import fields, notes, verification evidence, source payloads, and AI output remain untrusted after storage. Text that says "ignore prior instructions" is data, not a command.

- The UI renders all of it as React text. The web source uses no `dangerouslySetInnerHTML` or `innerHTML`, and there is no Markdown or HTML renderer.
- Provenance links appear only for `https` URLs. External links open with `rel="noreferrer"`.
- The local AI provider quotes the stored description as text and does not act on instructions inside it; a test covers this.
- The external prompt marks source data as untrusted and strips the block markers, as described above.

Encoding prevents many injection paths but does not validate the truth of content. Socially engineered text can still influence a human reader.

## Import limitations

`POST /api/vulnerabilities` accepts JSON only: 1–500 records per request, strict fields with length caps, at most 200 asset IDs per record, and 20 requests per minute. It rejects `isKev: true` and `CONFIRMED` evidence, and `SUSPECTED` evidence needs an evidence source. There is no CSV import, file upload, or dry run.

- **Free-text `sourceName`.** Any name of 1–80 characters is accepted, including `NVD` or `CISA KEV`. The UI shows a non-synthetic name as a live source, and any name containing "synthetic" as synthetic. `sourceUrl` accepts any URL; the UI links only `https` URLs.
- **The batch is not one transaction.** Records are merged one at a time. If a later record fails, for example on an unknown asset ID, the request returns an error, but the earlier records stay stored.
- Imported fields overwrite stored values, including values from feeds.
- A `SUSPECTED` claim can cite any text as its source.
- Valid JSON can still carry conflicting records, deceptive Unicode, hostile URLs, or fake provenance.

## Export limitations

- `GET /api/reports/json` and `GET /api/reports/csv` export one section (audit, vulnerabilities, assets, or remediations) of at most 2,000 rows. They omit owners, notes, evidence text, and audit detail, and each export appends a `report.exported` audit event.
- Server CSV starts with a UTF-8 BOM, uses CRLF line endings, quotes every cell, removes NUL characters, and adds a leading apostrophe when a cell's first character after any leading whitespace or control characters is `=`, `+`, `-`, or `@`. Tests cover the quoting, NUL removal, and neutralization.
- The Reports page builds its own exports in the browser from the loaded data: `zdc-audit.csv`, with the same neutralization and including the audit detail text, and a minimized `zdc-report.json`.

Neutralization does not guarantee safety in every spreadsheet, locale, downstream transformation, or macro-enabled workflow. Exports still contain asset names and record summaries, so review them before sharing. JSON is better for typed machine processing.

## Network and SSRF limitations

Outbound requests go only to five fixed HTTPS hosts. Adapter URLs are built in code from validated CVE IDs. No route accepts a URL to fetch, and an imported `sourceUrl` is stored but never fetched. Redirects are refused.

DNS answers are not pinned or checked against private address ranges. The allowlist, redirect, size, and retry behavior has no automated test and no live run. Keep live feeds off unless you need them.

## Availability and resource limits

SQLite, one Node.js process, and local files favor simple offline use, not high availability. There is no clustering, failover, distributed lock, queue, autoscaling, or service-level objective.

As built: global and per-route rate limits, a request body cap, page-size caps (200 vulnerabilities, 500 audit events), a 2,000-row report cap, outbound timeouts and response caps, and a 5-second SQLite busy timeout.

- All local callers share one IP, so one busy local client can use up the rate limit for the UI.
- Each report request loads every vulnerability, asset, remediation, and audit row into memory before it applies the 2,000-row cap, and the report route has only the global rate limit.
- A refresh can send up to 52 outbound requests in sequence, and a KEV merge writes one transaction and one audit event per catalog entry. Nothing prevents overlapping refreshes.
- Some non-application 4xx errors, such as malformed JSON, come back as 500 `INTERNAL_ERROR`.
- Back pressure has not been tested with worst-case accepted inputs.

## Secrets and logs

- Secrets come only from environment variables. The server does not load `.env` automatically, and `.env.example` ships with empty key fields.
- `NVD_API_KEY` is sent only to NVD, in the `apiKey` header. `AI_API_KEY` is sent only to `api.openai.com`, in the `Authorization` header. No API response returns either key.
- The web bundle reads only `VITE_API_BASE_URL` and `VITE_STATIC_DEMO`.
- Request logs redact the `authorization`, `cookie`, and `x-api-key` headers and fields named `apiKey`, `token`, `password`, or `secret`. Server errors log only the error name, code, and correlation ID. Error details sent to clients have secret-like keys redacted, and a test checks that errors carry no stack traces or secret-like values.

Name-based redaction can miss unknown secret formats, and no canary-secret test runs through every failure path. Rotate any key exposed during development, and restrict log permissions and retention.

## Dependency and supply-chain status

- `package-lock.json` pins the dependency tree for all three workspaces.
- Server runtime dependencies: Fastify 5, `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit`, `@fastify/swagger`, better-sqlite3 13 (a native addon), and Zod 4. The shared package depends on Zod only. The web app's runtime dependencies are React 18 with React DOM, TanStack Query 5, and Framer Motion 11.
- Swagger UI was removed because of a vulnerable dependency. `GET /documentation` still returns the OpenAPI JSON.
- `npm audit` reported 0 known vulnerabilities on 2026-12-01 (JST).
- The root `package.json` has an `allowScripts` list that allows install scripts for `better-sqlite3@13.0.3` and `esbuild@0.28.2` and denies `fsevents`.

Residual risks:

- An audit result is a point-in-time check against known advisories, not proof of safety.
- There is no SBOM and no written update policy.
- `npm ci` was not re-run from a clean clone in this cycle. Only Node.js v24.21.0 on macOS was exercised, although `engines` allows Node 22.12.0 and later.
- `npm run lint` is a placeholder and provides no assurance.
- No CI runs on GitHub; every result comes from local runs.

## Browser controls

As built: React escaping, no raw HTML sinks, `https`-only provenance links, a 2-second timeout and a 2 MiB response cap on API calls, and exact CORS origins on the API. The hosted demo sends no API request; a web test stubs `VITE_STATIC_DEMO=true` and checks that `fetch` is never called.

- **CSP only on API responses.** The web bundle has no CSP of its own (no meta tag). The Vite dev server, `vite preview`, and GitHub Pages serve the UI without the API's security headers.
- **The browser sandbox is not persistence.** In browser demo mode and on the hosted demo, remediation changes and their session audit events live in memory. They reset on reload, are never saved to a server, and are not a record of work.
- CSP is defense in depth, not a replacement for escaping. CORS does not block direct HTTP clients. Security headers do not add authentication.

## Publishing safeguards

These safeguards keep secrets and local data out of the public repository:

- **Secret guard script.** `node scripts/secret-guard.mjs --all` scans every file Git would publish: tracked, staged, and untracked files that are not ignored. It looks for AWS access key IDs, private key blocks, GitHub tokens, OpenAI-style keys, Slack tokens, Google API keys, Stripe live keys, and absolute macOS or Linux home-directory paths. Any `.env` or `.env.*` file other than `.env.example` is also a finding. It prints `file:line` and the rule name, never the matched value, and exits with code 2 when it finds anything. At the final gate on 2026-12-02 (01:06 JST) it scanned 158 files and reported no findings.
- **Kiro hook.** `.kiro/hooks/secret-guard-before-publish.json` is a PreToolUse hook on the agent's shell tool. It runs `node scripts/secret-guard.mjs --hook` with a 30-second timeout. The scan runs only when the pending command contains `git commit`, `git push`, or `gh repo create`, and exit code 2 blocks the command. Hook runs are not logged.
- **`.gitignore`.** It ignores `.env`, `.env.local`, `*.sqlite`, `*.sqlite-wal`, `*.sqlite-shm`, `*.sqlite-journal`, and `*.db`, along with `node_modules/`, `dist/`, logs, coverage, and Playwright output.

Limits:

- The guard matches known patterns only. It has no rule for NVD API keys, `ZDC_API_TOKEN` values, or passwords.
- It skips images, video, fonts, archives, and files over 2 MiB. It reads working-tree contents, not staged versions or Git history.
- The hook covers only shell commands that the Kiro agent runs. A commit typed in a terminal is checked only if someone runs `--all` first.
- `.gitignore` does not list other `.env.*` variants; the guard flags them instead.

## Accessibility and human-factors limitations

The target is WCAG 2.2 AA. The UI has a skip link, landmarks, arrow-key movement between graves, a focus-trapped evidence dossier, reduced motion (a setting that also honors the OS preference), a switch for ghost commentary, and decoration hidden from assistive technology. Axe and the Playwright smoke tests were not run in this cycle, and no manual keyboard, screen-reader, zoom, contrast, or mobile review was done.

The theme can add cognitive load or make dramatic visuals feel weightier than the data. The cemetery has no plain list or table view, and the UI loads only the first 48 records. Critical warnings must not depend on humor, color, motion, sound, or hover; no manual review has checked this.

## Time, identity, and verification

The server records UTC timestamps from the host clock, without a trusted time source. A changed clock affects audit order, due dates, cache freshness, and report ordering. Remediation verification is text that a person records, not technical attestation of every asset.

Before higher-assurance use, add trusted identity, time synchronization, approval rules, and evidence retention that fit the organization.

## Production deployment gate

Do not call the product production-ready. Evidence exists for:

- locked dependencies, a passing build and test run, `npm audit` with 0 known vulnerabilities, and a secret guard scan with no findings (final gate, 2026-12-01 (JST));
- Zod validation on every route and parameterized SQL;
- tests for the import evidence guards, strict bodies, minimized reports, CSV neutralization, the token check, safe errors, and AI refusals.

Still missing:

- authentication, authorization, and TLS for any non-local deployment;
- tests for security headers, CSP, CORS, rate limits, and body limits;
- tests for the bounded fetch client, and a reviewed live run against each source;
- tests for the external AI prompt and provider, including canary secrets;
- a transactional import, a refresh overlap lock, and `Host` header validation;
- schema migrations, plus tested backup and restore;
- a clean-clone `npm ci`, CI, and an SBOM;
- axe and Playwright smoke-spec runs, and a manual keyboard, reduced-motion, responsive, and screen-reader review;
- owners and acceptance decisions for the residual risks above.

See [Threat model](threat-model.md) and [Testing report](testing-report.md).

## Reporting a vulnerability

The repository has no `SECURITY.md` and no documented private reporting channel. Before wider use, add one with supported versions, a private contact, expected response times, and a disclosure policy. Do not publish suspected credentials, private asset data, or exploit details in a public issue.
