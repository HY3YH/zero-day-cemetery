# Data Sources and Provenance

This document describes the threat-intelligence adapters and the synthetic demo data as built. Setup steps are in [Installation](installation.md#live-threat-feeds). Security caveats are in [Security limitations](security-limitations.md).

## Status

- **Adapters exist for four sources:** NIST NVD, the CISA Known Exploited Vulnerabilities (KEV) catalog, FIRST EPSS, and OSV.dev. The code is in `packages/server/src/adapters/`.
- **Off by default.** No request leaves the machine unless two gates are open (see [Opt-in refresh](#opt-in-refresh)).
- **Never run against the real sources.** No recorded test or demo contacted NVD, CISA, FIRST, or OSV. The endpoints, limits, and accepted shapes below come from the code. Upstream behavior has not been observed.
- **Fixture tests.** `packages/server/tests/adapters.test.ts` runs each parser on a small fixture. It checks that NVD and OSV records carry no exploitation fields, that a CISA KEV entry becomes KEV membership with `CONFIRMED` evidence, that EPSS numeric strings parse, and that malformed payloads are rejected. `packages/server/tests/api.test.ts` checks that a refresh with feeds off returns `DISABLED`, and that a failing (mocked) network becomes an `ERROR` source status instead of a failed API call.
- **Demo data is synthetic.** Every record in the seeded database, the browser demo, and the hosted demo is invented and labeled (see [Synthetic data](#synthetic-data)).

## Interpretation rules

The four source types answer different questions:

| Data | Question it helps answer | What it does **not** establish |
|---|---|---|
| NVD CVE/CVSS | What is the vulnerability and how severe is it under a CVSS assessment? | That exploitation has occurred or will occur |
| CISA KEV | Has CISA included the CVE in its catalog based on known exploitation? | That a specific local asset was attacked or compromised |
| FIRST EPSS | What exploitation-activity probability and percentile does the model currently assign? | Severity, guaranteed exploitation, or proof of exploitation |
| OSV | Which open-source package ecosystems and versions are affected? | Local package presence unless the user supplies matching asset/package context |
| Internal priority | How should this installation rank work using evidence plus local context? | An official CVSS, EPSS, CISA, NIST, or OSV score |
| Simulation | How do selected defensive assumptions change modeled exposure? | Exploitation evidence, incident confirmation, or breach probability |

A high CVSS or EPSS value can change `CRITICAL`, `WATCHLIST`, or internal priority inputs under documented rules. Neither value can independently set `KNOWN_EXPLOITED`. As built, HIGH or CRITICAL severity on an internet-exposed asset gives `CRITICAL`, and an EPSS of 0.1 or more (or `SUSPECTED` evidence) gives `WATCHLIST`. Only KEV membership or `CONFIRMED` evidence gives `KNOWN_EXPLOITED`. Remediation states take precedence over all three.

## Sources and adapters

Each adapter validates the response with a Zod schema before it normalizes anything. The schemas cap field lengths and array sizes, and one entry that breaks a cap fails the whole response.

### NIST National Vulnerability Database (NVD)

- **Purpose:** CVE descriptions, publication and modification times, affected-product hints, and CVSS metrics.
- **Official documentation:** [NVD Vulnerability APIs](https://nvd.nist.gov/developers/vulnerabilities)
- **Developer start page and usage notice:** [NVD Start Here](https://nvd.nist.gov/developers/start-here)
- **API endpoint:** [https://services.nvd.nist.gov/rest/json/cves/2.0](https://services.nvd.nist.gov/rest/json/cves/2.0)

Adapter (`nvd.ts`):

- **Request:** `GET` with `cveId=<CVE ID>`, one request per ID, at most 25 IDs per refresh. On an empty database it sends one request with `resultsPerPage=100` and no date range. There is no pagination.
- **Credential:** `NVD_API_KEY` is optional. It is sent only to NVD, in the `apiKey` header, and may support a higher upstream request allowance.
- **Accepted response:** up to 2,000 CVE entries. Per CVE: up to 100 descriptions of up to 20,000 characters, 20 metrics per CVSS version, and 100 configurations.
- **Cache:** 6 hours, key `NVD:<CVE ID>` (or `NVD:latest:100`).
- **Sets:** summary (English description, first 2,000 characters), description, vendor and product from the first CPE match (or `null`), published and last-modified times, the CVSS base score (v3.1, then v3.0, then v2, else `null`), and the severity derived from that score.
- **Provenance:** `NVD`, `https://nvd.nist.gov/vuln/detail/<CVE ID>`, with NVD's last-modified time.
- **Never sets** KEV membership or exploitation evidence. A CVSS score, description wording, or reference tag is never read as exploitation.

The product names NVD as a data source without implying that NIST endorses it; see the usage notice linked above.

### CISA Known Exploited Vulnerabilities (KEV) Catalog

- **Purpose:** evidence that CISA lists a CVE as known exploited.
- **Official catalog:** [CISA Known Exploited Vulnerabilities Catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog)
- **Official JSON feed:** [known_exploited_vulnerabilities.json](https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json)

Adapter (`cisa-kev.ts`):

- **Request:** one `GET` of the whole JSON feed. The adapter ignores the ID list. No credential.
- **Accepted response:** up to 10,000 entries, each with `cveID`, `vendorProject`, `product`, `vulnerabilityName`, `dateAdded`, `shortDescription`, `requiredAction`, and `dueDate`.
- **Cache:** 6 hours, key `CISA_KEV:catalog`.
- **Sets:** `isKev: true`, exploitation evidence `CONFIRMED` with the catalog page as its source, summary (vulnerability name), description, vendor, product, update time (`dateAdded`), and remediation available when `requiredAction` is not empty. The due date, required-action text, ransomware-use field, and notes are validated but not stored.
- **Provenance:** `CISA KEV`, the catalog page URL, with `dateAdded` as the update time.
- **Merges the whole catalog.** Every entry is merged into the open database. Entries without a matching record become new vulnerabilities.

This fixed adapter is the only code path that sets KEV membership or `CONFIRMED` evidence on real data; generic imports cannot. KEV membership does **not** show that any asset in the local inventory was attacked. Nothing reconciles removals: a CVE that leaves the catalog keeps its KEV flag in the database.

### FIRST Exploit Prediction Scoring System (EPSS)

- **Purpose:** dated EPSS probability and percentile for CVE IDs.
- **Official overview:** [FIRST EPSS](https://www.first.org/epss/)
- **Data guidance:** [FIRST EPSS data](https://www.first.org/epss/data)
- **API documentation:** [FIRST REST API: EPSS](https://api.first.org/epss/)
- **API endpoint:** [https://api.first.org/data/v1/epss](https://api.first.org/data/v1/epss)

Adapter (`epss.ts`):

- **Request:** one `GET` with `cve=<comma-separated IDs>` for up to 100 IDs. No request when the database has no records. No credential.
- **Accepted response:** up to 2,000 entries. `epss` and `percentile` must be numbers or numeric strings between 0 and 1.
- **Cache:** 24 hours, key `FIRST_EPSS:<sorted IDs>`.
- **Sets:** EPSS probability and percentile only.
- **Provenance:** `FIRST EPSS`, `https://www.first.org/epss/`, record ID `<CVE ID>:<EPSS date>` (the retrieval date when the response has no date).
- **Never sets** exploitation evidence. EPSS is a model output that changes over time. It is not a severity score and not proof of exploitation.

### OSV.dev

- **Purpose:** open-source package advisories, aliases, and fixed-version information.
- **Official API documentation:** [OSV API](https://google.github.io/osv.dev/api/)
- **Record lookup used by the adapter:** [GET /v1/vulns/{id}](https://google.github.io/osv.dev/get-v1-vulns/)
- **Query endpoint documentation (not used by the adapter):** [POST /v1/query](https://google.github.io/osv.dev/post-v1-query/)
- **API base:** [https://api.osv.dev/v1/](https://api.osv.dev/v1/)

Adapter (`osv.ts`):

- **Request:** one `GET https://api.osv.dev/v1/vulns/<CVE ID>` per ID, at most 25 IDs per refresh. No package queries. No request when the database is empty. No credential.
- **Accepted response:** one OSV record with a `modified` time; up to 200 aliases, 1,000 affected entries, 100 ranges per entry, and 1,000 events per range.
- **Cache:** 12 hours, key `OSV:<CVE ID>`.
- **Sets** (only when the OSV ID or one of its aliases is a valid CVE ID): summary, description (`details`), vendor (the first package's ecosystem, such as `npm`), product (the first package's name), published and modified times, and remediation available when any range has a `fixed` event. Version ranges are not stored.
- **Provenance:** `OSV`, `https://osv.dev/vulnerability/<OSV ID>`, with OSV's `modified` time.
- **Never sets** exploitation evidence. Zero-Day Cemetery does not inspect repositories or hosts to find packages.

## Bounded fetch and cache

Every adapter request goes through `BoundedFetchClient` (`adapters/bounded-fetch.ts`).

| Control | As built |
|---|---|
| Destination | HTTPS only, with an exact host allowlist: `services.nvd.nist.gov`, `www.cisa.gov`, `api.first.org`, `api.osv.dev`, `api.openai.com`. URLs with credentials are refused. Adapter URLs are fixed in code; no request field supplies a URL. |
| Redirects | `redirect: 'error'`. A redirect fails the attempt like a network error. |
| Timeout | `EXTERNAL_TIMEOUT_MS` per attempt (default 8,000 ms). |
| Response size | `EXTERNAL_RESPONSE_LIMIT_BYTES` (default 2,000,000 bytes), checked against `Content-Length` and again while the body streams. |
| Body | Must decode as UTF-8 and parse as JSON. The content type is not checked. |
| Retries | Up to 3 attempts on network errors, timeouts, and HTTP 408, 429, or 5xx. The waits are 200 ms, then 400 ms; a numeric `Retry-After` is honored up to 2 s. Other 4xx, oversized, and non-JSON responses fail at once. |
| Spacing | Minimum gap between request starts per source, within one process: NVD 650 ms, CISA KEV 250 ms, EPSS 250 ms, OSV 150 ms. |
| Cache | SQLite table `source_cache`, one row per cache key, holding the raw JSON, its SHA-256 digest, the retrieval time, and the expiry. |

How a request uses the cache:

1. The client reads the cache row first. A row counts only if its digest matches and it is between 0 and 7 days old.
2. A row that has not expired answers without a network call.
3. Otherwise the client fetches. A successful response replaces the row, with the adapter's TTL.
4. If the fetch fails, a usable expired row (at most 7 days old) answers instead. Without one, the source fails.

Limits:

- The raw payload is cached before the adapter validates it. A response that fails validation keeps failing from the cache until it expires.
- The digest detects corruption, not tampering. Anyone who can write the database can recompute it. No feed signature is checked.
- Expired rows are never deleted. A purge helper exists in the repository, but nothing calls it.
- No automated test covers allowlist rejection, redirect refusal, the size cap, retries and `Retry-After`, the digest and age checks, the stale fallback, or the spacing.
- `api.openai.com` is on the allowlist, but the OpenAI provider sends its request without this client (see [Security limitations](security-limitations.md#external-ai-limitations)).

## Source health

The `source_health` table holds one row per source. The Threat Intelligence page shows it as a badge, a record count, and "Retrieved … UTC" (the last success) or "Never retrieved".

| Stored status | Set when | Badge in the UI |
|---|---|---|
| `NEVER` | Initial value; no refresh has run | OFFLINE |
| `DISABLED` | A refresh was requested while a gate was closed; no network call | OFFLINE |
| `FRESH` | Every response in the run came from the network | HEALTHY |
| `CACHED` | At least one response came from an unexpired cache row | STALE |
| `STALE` | A request failed and an expired cache row answered | STALE |
| `ERROR` | Fetching failed with no usable cache row, or the payload failed validation | OFFLINE |

In browser demo mode and on the hosted demo, the cards show fixed `DEMO` entries for the synthetic data instead.

- Each row also keeps the last attempt, the last success, the record count, the cache expiry, and a safe error message: failed validation, timed out, exceeded the size limit, or refresh failed. Raw upstream errors are not stored or returned.
- A failed or disabled refresh keeps the previous last-success time, so a failed source never shows a new retrieval time.
- NVD and OSV send one request per ID. One failed request fails the whole source for that run; responses already received stay cached.
- Merging is not one transaction. If one record fails to merge, the source reports `ERROR` and the records merged before it stay.
- On an empty database, EPSS and OSV make no request and still report `FRESH` with 0 records.

## Merge rules

- Records are matched by CVE ID only (uppercase `CVE-`, a year from 1900 to 2099, and 4 or more digits). A feed record for an ID that is not in the database creates a new vulnerability.
- Fields that a source returns overwrite stored values, including with `null`. NVD writes a `null` CVSS score, vendor, or product when it has none. OSV replaces vendor and product with the package ecosystem and name.
- Sources run in the order requested. The UI, the CLI, and a request without `sources` use NVD, CISA KEV, FIRST EPSS, OSV, so OSV writes last.
- KEV membership and `CONFIRMED` evidence never revert once stored.
- Provenance keeps one entry per source name and source record ID, newest first, at most 32 per record. Each EPSS observation date adds an entry, so frequent EPSS refreshes push the oldest entries, including an original import entry, off the list.
- After each merge, the official state is recomputed from evidence, local exposure, and remediation status.
- Feeds never change assets, assignments, controls, owners, remediation tasks, or settings.
- Each merged record is written in its own transaction with a `vulnerability.created` or `vulnerability.updated` audit event (actor `intelligence:<SOURCE>`). Each enabled refresh ends with one `intelligence.refreshed` event (actor `local-system`) listing every source's status and merged count. A refresh blocked by a gate writes no audit event.
- The merge does not check for synthetic provenance. A feed record that shares an ID with a synthetic record would be merged into it.

## Provenance record

Each vulnerability stores a list of provenance entries:

| Field | Content |
|---|---|
| `sourceName` | `NVD`, `CISA KEV`, `FIRST EPSS`, `OSV`, `synthetic-seed`, or the free-text name of an import (`local-import` by default) |
| `sourceUrl` | Record or catalog page, when known |
| `sourceRecordId` | Upstream identifier: CVE ID, OSV ID, or `<CVE ID>:<EPSS date>` |
| `retrievedAt` | UTC time of the retrieval that produced the payload. Data served from the cache keeps its original time. |
| `updatedAt` | Upstream modification time, when the source gives one |
| `synthetic` | `true` only for synthetic seed data |

- The UI treats an entry as synthetic when `synthetic` is true or the source name contains "synthetic", and as a live source otherwise. Only `https` source URLs become links.
- Cache use shows on the source health cards, not on each record. A record's retrieval time shows its age.
- The evidence dossier, AI citations, and the server's JSON report keep the source name, record ID, and retrieval time.
- Import source names are free text, so an import can call itself `NVD`. See [Security limitations](security-limitations.md#import-limitations).

## Opt-in refresh

A refresh contacts a source only when both gates are open:

1. `ENABLE_LIVE_FEEDS=true` in the environment of the process that runs it (the API server or the CLI).
2. The in-app setting "Enable live threat feeds", stored in the database and off by default. The Settings page saves it to the API when connected. `PATCH /api/settings` with `{"liveFeedsEnabled": true}` also works.

Otherwise a refresh makes no network call, marks each requested source `DISABLED`, and returns `liveFeedsEnabled: false`. `GET /api/health` reports `"mode": "LIVE_FEEDS_ENABLED"` only when both gates are open.

Ways to start a refresh:

- **UI:** Threat Intelligence → "Refresh sources". The button stays disabled until the browser's copy of the setting is on, and it requests all four sources. The web client gives up on any API call after 2 seconds, so a refresh that takes longer shows "Refresh was not performed" while the server keeps running it. Check source health again afterwards.
- **API:** `POST /api/intelligence/refresh`, with an optional body `{"sources": [...]}` naming 1–4 of `NVD`, `CISA_KEV`, `FIRST_EPSS`, `OSV`. It is limited to 4 requests per 10 minutes per client IP.
- **CLI:** `npm run refresh --workspace @zdc/server`. It refreshes all four sources, takes no arguments, and prints the outcomes as JSON. A failing source shows as `ERROR` in that output and the exit code stays 0. The exit code is 1 only when the run itself fails, for example on invalid configuration. There is no `intelligence:refresh` script.

What one enabled refresh requests:

| Source | Requests | Which IDs |
|---|---|---|
| NVD | Up to 25 | The first 25 IDs of the list. On an empty database, one unfiltered page of up to 100 records. |
| CISA KEV | 1 | The whole catalog |
| FIRST EPSS | 1 | All IDs of the list |
| OSV | Up to 25 | The first 25 IDs of the list |

The list holds the first 100 CVE IDs in sort order, read once when the refresh starts. On an empty database the first refresh brings in the KEV catalog and one NVD page, and EPSS and OSV data arrive with the next refresh. After a KEV merge, real CVE IDs sort ahead of the synthetic 2099 IDs.

**Scheduling caveat: there is no overlap lock.** Nothing stops the UI, the API, and the CLI from refreshing at the same time, and separate processes do not share request spacing. One run can send up to 52 requests one after another, each allowed 8 s per attempt by default, so a slow upstream can stretch a run over several minutes. If you schedule the CLI:

- prevent overlapping runs (for example with `flock -n` on Linux) and space runs wider than one run;
- run it under a least-privileged account and protect its log;
- check each provider's current usage terms first. The 650 ms NVD spacing has not been compared with NVD's published limits, which may be lower for clients without an API key.

Scheduling has not been tested. A scheduled refresh is outbound retrieval only; it never scans assets.

## Synthetic data

All demo data is invented. Three separate generators produce it:

| Data set | Code | Size | CVE IDs | Used by |
|---|---|---|---|---|
| Server seed | `packages/server/src/db/seed-data.ts` | 500 vulnerabilities, 50 assets, 500 assignments, 20 remediation tasks | CVE-2099-10001 to CVE-2099-10500 | The local database: seeded into an empty database when `NODE_ENV=development` (the default) or `SEED_DEMO_DATA=true`, or by `npm run seed` |
| Shared generator | `packages/shared/src/synthetic.ts` | 500 vulnerability/asset pairs by default (200–2,000), seed 2026 | Like CVE-2020-1000: years 2020–2026, numbers 1000–1071 | Shared tests only |
| Browser records | `packages/web/src/data/demo-data.ts` | 48 vulnerabilities, with demo assets and six remediation tasks | CVE-2099-12000 to CVE-2099-12047 | Browser demo mode, the browser sandbox, and the hosted GitHub Pages demo |

Labels:

- **Server seed:** provenance `synthetic-seed` with `synthetic: true`, summaries that start with "Synthetic", and a description that calls the record generated demonstration data. Assets are named "Synthetic asset 001" to "050", owners use `example.invalid` addresses, and the audit actor is `synthetic-seed`. Every 19th record (26 of 500) carries a synthetic KEV flag with `CONFIRMED` evidence attributed to `synthetic-seed`. These are scenario flags, not CISA KEV membership. The dossier shows "Synthetic KEV scenario only" and the known-exploited queue shows "Synthetic KEV scenario".
- **Browser records:** provenance kind `synthetic-seed` from "Synthetic Scenario Registry". Each description calls the record an invented defensive scenario, and their KEV flags are fictional as well.
- **Shared generator:** the dataset label "SYNTHETIC DEMONSTRATION DATA — not verified vulnerability intelligence" and provenance kind `synthetic-seed`.
- **Mode labels:** the sidebar shows "LOCAL SYNTHETIC DATA" when the API serves seeded data, "BROWSER DEMO MODE" when the API is unreachable, and "STATIC BROWSER DEMO" on the hosted build, each with a banner.

**Why the year 2099.** No real CVE uses that year, so a seeded ID cannot be read as a claim about a real CVE. It also means a live NVD, EPSS, or OSV lookup on the demo database has no real record to match. How each upstream answers an ID it does not hold (an empty result or an HTTP error) has not been tested; an HTTP error makes that source report `ERROR` for the run. Only the ID year is fictional. Published dates stay in 2022–2025 (server seed) and 2023–2025 (browser records), and the other values depend on the record index, not on the year. The shared generator still uses real years. Its IDs may coincide with real CVE IDs, but those records exist only inside test runs and never reach the database or the UI.

**Hosted demo.** The GitHub Pages demo (https://hy3yh.github.io/zero-day-cemetery/) is a static build made with `VITE_STATIC_DEMO=true`. It uses only the 48 browser records and makes no API, feed, or AI request. Remediation changes there stay in the browser tab until reload.

**Real data needs its own database.** Do not enable live feeds on the demo database. The KEV adapter would merge the whole real catalog next to the synthetic records, and later refreshes would query those real IDs. Use a separate `DATABASE_PATH` with `NODE_ENV=production` and `SEED_DEMO_DATA=false`, as described in [Installation](installation.md#live-threat-feeds).

## Known gaps

- No live run against any source, and no check of the adapters against the current upstream schemas.
- No NVD pagination or date-range sync, and no OSV package queries. Each refresh covers at most 25 NVD and OSV IDs and 100 EPSS IDs, chosen by ID order, not by priority.
- KEV removals are not reconciled, and a feed can overwrite a stored value with `null`.
- No refresh overlap lock, and the UI's 2-second client timeout misreports long refreshes.

## Source and licensing note

Source descriptions in this document were paraphrased from the linked official documentation. Content was rephrased for compliance with licensing restrictions. Consult each provider's current terms, attribution requirements, schema, and request guidance before enabling an adapter. Zero-Day Cemetery must not imply endorsement by NIST, CISA, FIRST, Google, or any upstream project.
