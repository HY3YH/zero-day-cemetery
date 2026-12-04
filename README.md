# Zero-Day Cemetery

> **Bury vulnerabilities before they rise.**

Zero-Day Cemetery is a local-first, defensive tool for vulnerability triage, prioritization, and remediation tracking. It serves security analysts who need exact scores and provenance, and system owners who need a plain answer about what to fix first. Each vulnerability is a gravestone: the haunted theme makes a long queue approachable, while the text on every stone states the evidence exactly, so a high CVSS or EPSS score never turns into a claim of exploitation.

Built with Kiro for Kiroween 2026.

- **Live demo:** <https://hy3yh.github.io/zero-day-cemetery/>. A static, browser-only build with synthetic data only. It makes no API, feed, or AI requests, and remediation changes run in a browser sandbox that resets on reload.
- **Devpost:** <https://devpost.com/software/zero-day-cemetery> (Kiroween 2026, Costume Contest).
- **Demo video:** <https://youtu.be/S1yu_G6DmBk> (2:52, on-screen captions, no audio). It was recorded from the running local app by [`scripts/record-demo.mjs`](scripts/record-demo.mjs).

**Status:** working local-first app. At the final gate on 2026-12-02 (01:06 JST), on macOS with Node.js v24.21.0 and npm 11.19.0, `npm run build` succeeded, `npm test` passed 242 tests in 26 files with 0 failures (shared 142 in 10 files, server 39 in 6, web 61 in 10), `npm audit` reported 0 known vulnerabilities, and the secret guard (`node scripts/secret-guard.mjs --all`) reported no findings. The [testing report](docs/testing-report.md) has the details and lists what was not run.

## Screenshots

![Cemetery Overview with the synthetic-data banner, the first-visit guide, and the metrics](docs/screenshots/cemetery-overview.png)
*Cemetery Overview in local API mode: the banner says the data is synthetic, and the first-visit card suggests three things to try.*

![Tombstone graves ranked by internal priority; KEV flags read "synthetic flag"](docs/screenshots/cemetery.png)
*Tombstones ranked by internal priority. Each stone states CVSS, EPSS, KEV, and the official state as text, and ends with "Synthetic record".*

![Evidence dossier for CVE-2099-10131](docs/screenshots/evidence-dossier.png)
*Evidence dossier for synthetic record CVE-2099-10131: CVSS 10.0 and EPSS 99%, yet official state Watchlist, because it has no KEV flag or confirmed evidence.*

![Zombie Outbreak Simulator result and exposure chart](docs/screenshots/simulator.png)
*Zombie Outbreak Simulator: a deterministic what-if over a synthetic scenario, labeled "Hypothetical simulation — not exploitation evidence."*

![Patch Necromancer board after a failed verification](docs/screenshots/remediation-reopened.png)
*Patch Necromancer after a failed verification moved a synthetic task to Reopened.*

![AI Gravedigger analysis](docs/screenshots/gravedigger.png)
*AI Gravedigger answer from the deterministic local provider, grounded in a synthetic record's fields.*

## Quick start

You need Node.js 22.12 or later (verified with v24.21.0) and npm (verified with 11.19.0). No API keys, accounts, or network feeds are required.

```bash
git clone https://github.com/HY3YH/zero-day-cemetery.git
cd zero-day-cemetery
npm install
npm run dev
```

Open <http://localhost:5173>. `npm run dev` first builds the shared package (its `predev` step), then starts the API on `http://127.0.0.1:8787` and the Vite web app, which proxies `/api` to the API. On first start the API fills its empty database with 500 synthetic vulnerabilities and 50 synthetic assets. The banner then reads "Local synthetic demonstration data is active", the sidebar shows LOCAL SYNTHETIC DATA, and a first-visit card, "Three things to try", suggests where to start.

- **Reset the demo data:** stop the server, delete `packages/server/data/zero-day-cemetery.sqlite*`, and start again. This also deletes every local task and audit event.
- **Browser-only mode:** run `npm run dev:web` without the API. The sidebar shows BROWSER DEMO MODE, and the app uses 48 browser-generated synthetic records (CVE-2099-12000 to CVE-2099-12047). Remediation changes stay in the browser tab.
- **Windows:** `npm run dev` joins two commands with `&`, which needs a POSIX shell. Run `npm run dev:server` and `npm run dev:web` in two terminals instead. Windows was not tested.
- **`npm start` and `npm run refresh`:** `npm start --workspace @zdc/server` and `npm run refresh --workspace @zdc/server` build nothing first. On a fresh clone, run `npm run build` once before them.

Configuration, live feeds, production builds, and troubleshooting are in [Installation and operations](docs/installation.md).

## What you can do

The sidebar has eight workspaces:

- **Cemetery Overview:** tombstones ranked by internal priority, each showing CVSS, EPSS, KEV, official state, and "Priority NN/100", with decorative state ornaments explained in the "How to read a grave" legend. Sort the graves, apply quick filters (Known exploited, Reopened, Awaiting verification, Internet-exposed, Missing data), read the fictional ghost commentary, and open any grave's Evidence dossier with a click or Enter.
- **Threat Intelligence:** health and retrieval time for NVD, CISA KEV, FIRST EPSS, and OSV ("Never retrieved" until a refresh), the known-exploited queue, and an opt-in "Refresh sources" button.
- **Zombie Outbreak Simulator:** compare patch delay, exposure, criticality, controls, and four remediation strategies in a deterministic what-if model, always labeled "Hypothetical simulation — not exploitation evidence."
- **AI Gravedigger:** Analyst, Executive, Remediation, or Evidence answers grounded in the record, with citations, stated uncertainty, and defensive next steps. The default provider, `deterministic-local`, needs no key or network.
- **Patch Necromancer:** a remediation board with enforced transitions. Passing or failing verification needs at least 5 characters of new evidence, a failed verification reopens the record, and with the API connected every change is saved with an audit event.
- **Asset Inventory:** the asset table (environment, exposure, criticality, controls, linked CVE IDs). Nothing is discovered or scanned.
- **Reports:** official state distribution, remediation outcomes, source freshness, a searchable audit trail, a formula-neutralized CSV audit export, and a minimized JSON report.
- **Settings:** reduce motion, turn ghost commentary off, enable live threat feeds, and adjust the seven scoring weights.

Step-by-step workflows are in the [User manual](docs/user-manual.md).

## Evidence integrity

| Term | What it is | What it is not |
|---|---|---|
| **Official state** | Evidence-based state: DORMANT, WATCHLIST, CRITICAL, KNOWN_EXPLOITED, REMEDIATION_IN_PROGRESS, REMEDIATED, REOPENED | A ghost, ornament, or animation |
| **Fictional presentation** | Grave ornaments, ghost commentary, and simulated "outbreaks", always labeled fictional or hypothetical | Evidence of exploitation or compromise |
| **Synthetic record** | An invented demo record with provenance `synthetic-seed` and a visible "Synthetic demo" badge | Verified threat intelligence |
| **Internal priority** | An explainable 0–100 product score built from seven weighted factors | A CVSS severity or an EPSS probability |

**The KEV rule.** Only CISA KEV membership or confirmed, attributed evidence makes a record KNOWN_EXPLOITED. CVSS and EPSS never do, however high they are. In the demo data, KEV flags are synthetic scenario flags shown as "Synthetic KEV scenario", not real CISA KEV membership. Generic imports cannot set KEV membership or confirmed evidence; only the fixed CISA KEV adapter can.

Two synthetic records show the rule. CVE-2099-10131 has CVSS 10.0 and EPSS 99% but no KEV flag or confirmed evidence, so it stays at Watchlist with internal priority 48.32. CVE-2099-10399 has CVSS 1.7, but its synthetic KEV flag and confirmed synthetic evidence make it Known Exploited, and an internet-exposed asset lifts its internal priority to 80.56.

**Why the year 2099.** Synthetic IDs use a fictional year: CVE-2099-10001 to CVE-2099-10500 in the server seed and CVE-2099-12000 to CVE-2099-12047 in the browser. An ID with a real year could match a real CVE and read as a claim about it. No real CVE record uses 2099.

## Defensive boundary

Zero-Day Cemetery manages risk records. It does not scan hosts or networks, discover assets, run exploits or proof-of-concept code, or deliver payloads. The simulator is arithmetic over a synthetic scenario. The AI Gravedigger refuses requests to automate exploitation, payload delivery, credential theft, persistence, or defense evasion. Threat feeds and external AI are off by default and each needs an explicit opt-in.

## Architecture

```mermaid
flowchart LR
  Web["@zdc/web<br/>React + Vite"] -->|HTTP JSON| API["@zdc/server<br/>Fastify + Zod"]
  Web -.->|API unreachable or static build| Fallback["Browser fallback<br/>synthetic records, in-tab sandbox"]
  API --> Shared["@zdc/shared<br/>pure domain rules"]
  API --> DB[("SQLite<br/>better-sqlite3")]
  API --> AI["AI provider interface"]
  AI --> Local["deterministic-local<br/>default, no network"]
  AI -.->|opt-in| OpenAI["OpenAI"]
  API -.->|opt-in| Feeds["NVD, CISA KEV, FIRST EPSS, OSV"]
```

Dependency direction:

- `@zdc/server` imports `@zdc/shared`. `@zdc/shared` depends only on Zod and does no I/O: schemas, CVE validation, official-state derivation, the remediation state machine, priority scoring, simulation, and the synthetic generator.
- `@zdc/web` imports neither package. It talks to the API over HTTP and keeps browser copies of the remediation rules, simulator model, priority weighting, and local AI answers for the fallback and the static demo.
- The opt-in paths are off by default. Feeds need `ENABLE_LIVE_FEEDS=true` plus the in-app setting. OpenAI needs `AI_PROVIDER=openai`, an `AI_API_KEY`, and `allowExternal: true` on the request.

## Testing

- `npm test` runs the shared (type check, then Vitest), server, and web (Vitest with jsdom) suites in order. Run one package with `npm run test --workspace @zdc/shared`, `@zdc/server`, or `@zdc/web`.
- **shared:** CVE validation, official-state precedence and boundary tables, all 36 ordered remediation status pairs, priority scoring, simulation, synthetic data, the AI fallback, and ghost commentary.
- **server:** adapter parsing with fixtures, API workflows, simulation strategy semantics, the AI refusal path, CSV formula neutralization, import forgery rejection, the bearer-token gate, and report minimization.
- **web:** navigation and landmarks, API data replacing fallback data, synthetic labels, the browser sandbox and static demo, audit formatting, and the simulator mapping.
- **Property-based tests** (fast-check, fixed seed 2026, 300 runs per property) in `packages/shared/test/properties.test.ts`: official state never reaches KNOWN_EXPLOITED from CVSS, EPSS, or exposure alone; remediation walks use only allowed transitions; scores stay within 0–100 with normalized weights; raising one risk factor never lowers priority; simulations are deterministic and labeled; synthetic datasets have unique IDs and synthetic provenance.

Per-package counts and the gate output are in the [testing report](docs/testing-report.md).

## Known limitations

- **G2:** priority category thresholds differ. Shared uses 25/50/75; the server and web use 35/60/80.
- **G3:** the server reaches shared through a compatibility layer (`packages/server/src/domain.ts`, `shared-compat.d.ts`) and mostly runs its own compatible priority code, so the shared property tests do not cover that path directly.
- The UI loads the first 48 records only (KEV first, then CVSS). There is no pagination, CVE search filters loaded records only, and the cemetery has no list or table view.
- "Assign" and "Record control" in Asset Inventory are browser-session previews. The API has no endpoints for them.
- There are no schema migrations. The `schema_migrations` table exists but is unused.
- Playwright end-to-end tests and axe checks were not run, and no manual keyboard, screen-reader, zoom, contrast, or mobile review was done.
- External AI is not reachable from the UI, which never sends `allowExternal`. Only OpenAI is implemented, and it was never called.
- Live NVD, CISA KEV, FIRST EPSS, and OSV requests were never run. The adapters are tested against fixtures.

The full list is in [Security limitations](docs/security-limitations.md) and [`.kiro/specs/zero-day-cemetery/tasks.md`](.kiro/specs/zero-day-cemetery/tasks.md).

## Built with Kiro

- **Steering** (`.kiro/steering/`): `product.md` holds the evidence rules (exploitation claims need CISA KEV membership or explicit evidence, official state stays apart from fiction, synthetic data is labeled, defensive only, sources are attributed). `tech.md` and `structure.md` fix the stack, the pure shared domain, Zod on every route, and deterministic tests.
- **Spec** (`.kiro/specs/zero-day-cemetery/`): `requirements.md` (R1–R10, 57 acceptance criteria), `design.md`, and `tasks.md` (8 phases, task statuses, known gaps).
- **`tasks.md` as a handoff ledger:** each session records what is done, what is not, and a prioritized handoff list. The 2026-12-01 session resumed from that list and started with gap G4.
- **Hooks** (`.kiro/hooks/`): an evidence-integrity prompt at session start, a configured `npm test` run after each spec task, and a secret guard. Before `git commit`, `git push`, or `gh repo create`, it runs `node scripts/secret-guard.mjs --hook` and blocks the command if publishable files contain credentials, private keys, a tracked `.env` file, or absolute home-directory paths.
- **Custom agent** `evidence-integrity-reviewer` (`.kiro/agents/`), created with Kiro's custom-agent-creator: a read-only reviewer that checks docs and UI copy against the evidence rules and returns file:line findings with a PASS, PASS WITH FIXES, or BLOCK verdict.
- **Sub-agents:** context-gatherer sub-agents inventoried the as-built web app and server and found the data-hydration, labeling, skip-link, and timestamp defects fixed on 2026-12-01. Parallel sub-agents then rewrote the documentation from a verified fact sheet.
- **Property-based testing** with fast-check for the shared domain rules (see [Testing](#testing)).

Details and evidence: [Kiro development evidence](docs/kiro-development-evidence.md).

## Documentation

| Document | Contents |
|---|---|
| [Installation and operations](docs/installation.md) | Prerequisites, run modes, configuration, live feeds, backup, troubleshooting |
| [User manual](docs/user-manual.md) | Workflows in each of the eight workspaces |
| [Architecture](docs/architecture.md) | Components, data flow, and domain rules |
| [Architecture decisions](docs/decisions.md) | Decision records and trade-offs |
| [API](docs/api.md) | Routes, validation, errors, and examples |
| [Data sources](docs/data-sources.md) | NVD, CISA KEV, FIRST EPSS, OSV: semantics, provenance, caching |
| [Threat model](docs/threat-model.md) | Assets, trust boundaries, threats, and controls |
| [Security limitations](docs/security-limitations.md) | Known gaps, non-goals, and deployment guidance |
| [Testing report](docs/testing-report.md) | What was executed, the results, and what was not run |
| [Traceability matrix](docs/traceability-matrix.md) | Requirements mapped to code and tests |
| [Completion checklist](docs/completion-checklist.md) | Definition of done and current status |
| [Kiro development evidence](docs/kiro-development-evidence.md) | How steering, specs, hooks, agents, and tests were used |
| [Hackathon submission](docs/hackathon-submission.md) | Kiroween 2026 submission text |
| [Demo storyboard](docs/demo-storyboard.md) | Timed script for the demo video |
| [Blog post draft](docs/blog-post-draft.md) | Draft write-up of the build |
| [Social posts](docs/social-posts.md) | Draft posts for #KiroweenHackathon26 |

## License

MIT. See [LICENSE](LICENSE).
