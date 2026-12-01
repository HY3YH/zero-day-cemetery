# Zero-Day Cemetery — Design

## 1. Architecture

```mermaid
flowchart LR
  Browser[React / Vite] -->|JSON REST| API[Fastify API]
  API --> App[Application Services]
  App --> Domain[Shared Pure Domain]
  App --> Repo[SQLite Repository]
  App --> AI[AI Provider Interface]
  App --> Intel[Threat Adapter Registry]
  Intel --> NVD[NVD]
  Intel --> KEV[CISA KEV]
  Intel --> EPSS[FIRST EPSS]
  Intel --> OSV[OSV]
  AI --> Fallback[Deterministic Local Provider]
  AI -. optional .-> LLM[External LLM]
```

### Package boundaries

- `@zdc/shared`: schemas, domain types, state derivation, scoring, simulation, ghost commentary, synthetic generator. No I/O.
- `@zdc/server`: persistence, adapters, cache, API, audit, AI orchestration.
- `@zdc/web`: accessible cinematic interface and client-side query state.

Dependency direction is `web → shared`, `server → shared`. Shared code never imports server or web code.

## 2. Domain model

### Vulnerability

| Field | Meaning |
|---|---|
| `id` | CVE identifier validated as `CVE-YYYY-NNNN…` |
| `summary`, `description` | Untrusted source text, rendered escaped |
| `cvss` / `severity` | Official severity metrics when supplied |
| `epss` / `epssPercentile` | FIRST probability and percentile, 0–1 |
| `isKev` | CISA KEV membership |
| `exploitationEvidence` | `NONE`, `SUSPECTED`, or `CONFIRMED`; source required when non-NONE |
| `officialState` | Evidence/lifecycle state, never a Halloween inference |
| `provenance` | `synthetic-seed`, source records, retrieval timestamps |
| `affectedAssets` | Assignment records carrying local context |

### Asset

Criticality is 1–5. Exposure is `INTERNAL`, `LIMITED`, or `INTERNET`. Compensating controls are explicit structured records. No asset discovery occurs.

### Remediation task

Statuses are `OPEN`, `IN_PROGRESS`, `VERIFYING`, `VERIFIED`, `FAILED`, `CANCELLED`. Verification failure sets the vulnerability state to `REOPENED`; verified completion sets it to `REMEDIATED` only when all active assignments are addressed.

### Audit event

Append-only event: actor, action, entity type/id, UTC timestamp, and scrubbed structured detail.

## 3. Evidence-based state derivation

Precedence:

1. Verified remediation → `REMEDIATED`
2. Failed verification after remediation → `REOPENED`
3. Active task → `REMEDIATION_IN_PROGRESS`
4. CISA KEV or confirmed evidence → `KNOWN_EXPLOITED`
5. High/critical severity plus high local exposure → `CRITICAL`
6. Elevated EPSS or suspected evidence → `WATCHLIST`
7. Otherwise → `DORMANT`

CVSS alone can contribute to `CRITICAL`, but never `KNOWN_EXPLOITED`.

## 4. Priority scoring

Each factor is normalized to 0–1, multiplied by a user weight, divided by total weight, and scaled to 0–100.

- Exploitation: 1.0 for KEV/confirmed, 0.45 suspected, 0 otherwise.
- EPSS: direct 0–1 probability.
- CVSS: score / 10.
- Asset criticality: max assigned asset criticality / 5.
- Exposure: internet 1, limited 0.5, internal 0.15.
- Remediation availability: 1 when remediation is available, 0.35 otherwise (urgency/actionability).
- Controls: risk remaining after controls (`1 - max effectiveness`).

The response includes raw value, weight, weighted contribution, label, and evidence. Weights default to exploitation 30, EPSS 18, CVSS 14, asset 16, exposure 14, remediation 4, controls 4.

## 5. Simulation

A pure time-step model advances daily. It calculates risk exposure rather than compromise probability:

`dailyExposure = priority × exposureModifier × controlModifier × unpatchedModifier`

The model compares baseline patch delay with a selected defensive strategy. A deterministic impact tier derives from accumulated exposure and asset value. No random exploit events appear. Output language says “simulated exposure” and never “breach occurred.”

## 6. Threat adapters

All adapters implement:

```ts
interface ThreatAdapter<T> {
  source: ThreatSource;
  fetch(query: ThreatQuery, context: FetchContext): Promise<AdapterResult<T>>;
}
```

`FetchContext` provides bounded fetch, token-bucket scheduling, cache, clock, and retry policy. Parsed records pass Zod validation before normalization. Cached payloads retain an expiry and SHA-256 digest. Feed errors are returned as source health entries, not fatal application errors.

## 7. AI safety design

`AiProvider.analyze(request, groundedContext)` receives only validated structured context. Vulnerability descriptions are wrapped as quoted source data. The deterministic provider uses templates and domain outputs. External providers, when configured, receive a fixed defensive system instruction and cannot call tools. Responses are post-processed to attach source citations and to reject attack-automation requests.

## 8. API surface

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Health and offline status |
| GET | `/api/dashboard` | Counts, freshness, trends |
| GET/POST | `/api/vulnerabilities` | Filter/list and safe import |
| GET | `/api/vulnerabilities/:id` | Full evidence and assignments |
| GET/POST | `/api/assets` | List/create assets |
| POST | `/api/prioritize` | Explainable score with optional weights |
| POST | `/api/simulations` | Deterministic what-if model |
| POST | `/api/ai/analyze` | Gravedigger analysis |
| GET/POST/PATCH | `/api/remediations` | Workflow operations |
| POST | `/api/intelligence/refresh` | Opt-in adapter refresh |
| GET | `/api/intelligence/status` | Source health/freshness |
| GET | `/api/reports/:format` | JSON or CSV audit export |
| GET/PATCH | `/api/settings` | Local product settings |
| GET | `/api/audit` | Paginated audit trail |

The full schemas are documented in `docs/api.md` and emitted by the server at `/documentation`.

## 9. UI information architecture

Persistent left navigation: Cemetery Overview, Threat Intelligence, Zombie Outbreak Simulator, AI Gravedigger, Patch Necromancer, Asset Inventory, Reports, Settings.

The cemetery uses CSS perspective, layered SVG/CSS fog, and Framer Motion transforms. Grave cards remain real semantic buttons in a responsive CSS grid. Visual flourish never replaces table/list access.

## 10. Security controls

- Fastify Helmet, CORS allowlist, global and endpoint rate limits.
- Zod body/query/params validation and small body limit.
- Parameterized SQLite statements; database located under ignored `data/`.
- CSV formula neutralization (`'=`, `'+`, `'-`, `'@`) on export.
- External fetch timeout, HTTPS-only source allowlist, response-size cap.
- Error handler returns correlation ID and safe message; details stay local.
- Audit mutations; redact likely secret keys before persistence/logging.
- React escaping; strict Content Security Policy in production.

## 11. Accessibility and performance

- WCAG 2.2 AA target: landmarks, skip link, labels, focus visibility, contrast, status text.
- `prefers-reduced-motion` disables fog drift, pulses, and layout transitions.
- Cemetery virtualizes/paginates large result sets and defaults to 48 visible graves.
- Query caching avoids repeated requests; assets are bundled locally.
- Mobile layout uses bottom/compact navigation and touch targets ≥44px.

## 12. Verification strategy

- Shared: unit tests for schemas, state machine, scoring, simulation, generator.
- Server: adapter fixtures, repository integration, route injection, offline behavior, AI fallback, exports.
- Web: component/navigation/accessibility tests; Playwright smoke at desktop/mobile.
- Build + test + dependency audit commands captured in `docs/testing-report.md`.
