# Kiro development evidence

This is the long form of the Devpost answer to "How did you use Kiro?" for Zero-Day Cemetery. Each claim points to a file in this repository or to the [testing report](testing-report.md). The final gate on 2026-12-02 (01:06 JST) covers the 2026-12-01 code changes and the property-based tests described here. It does not cover a run of the custom review agent, and hook runs are not logged.

## At a glance

| Kiro feature | Used | Evidence in the repository | Details |
|---|---|---|---|
| Kiro IDE agent sessions | Yes | The code, tests, and docs they produced; no transcripts are committed | [Kiro surfaces](#kiro-surfaces) |
| Kiro CLI, Kiro Web, Kiro Crew | Not recorded | The repository holds no artifacts from these clients | [Kiro surfaces](#kiro-surfaces) |
| Spec-driven development | Yes | `.kiro/specs/zero-day-cemetery/` | [Spec-driven development](#spec-driven-development) |
| Steering | Yes | `.kiro/steering/` | [Steering](#steering) |
| Agent hooks | Yes | `.kiro/hooks/` | [Agent hooks](#agent-hooks) |
| Custom agent | Yes (definition; no saved review output) | `.kiro/agents/evidence-integrity-reviewer.md` | [Custom agent](#custom-agent-evidence-integrity-reviewer) |
| Sub-agents | Yes | The fixes and regression tests that followed their reports | [Sub-agents](#sub-agents) |
| Property-based testing | Yes | `packages/shared/test/properties.test.ts` | [Property-based tests](#property-based-tests-with-fast-check) |
| MCP servers | No | No `.kiro/settings/mcp.json` | [Not used](#what-we-did-not-use) |
| Kiro powers | No | None installed or used | [Not used](#what-we-did-not-use) |

## Kiro surfaces

- Development ran in Kiro IDE agent sessions. The main session read the spec, edited code, ran the build and tests, and dispatched sub-agents.
- The steering files have no front matter, so Kiro includes them in every session by default. The sub-agent sessions on 2026-12-01 received them too.
- No session transcripts are committed. Session events in this document, such as a hook firing or a sub-agent finding, are reported by the session. Their results are in the code and tests.
- The repository holds no artifacts from Kiro CLI, Kiro Web, or Kiro Crew, so this document makes no claim about them.

## Spec-driven development

The spec in `.kiro/specs/zero-day-cemetery/` has three files. Phase 1 of `tasks.md` orders steering, requirements, and design before the package skeleton.

```mermaid
flowchart LR
  ST["Steering: product, tech, structure"] --> RQ["requirements.md: R1 to R10"]
  RQ --> DS["design.md"]
  DS --> TK["tasks.md: phases, gaps, handoff"]
  ST --> SE["Kiro agent session"]
  TK --> SE
  HK["Hooks"] --> SE
  SE --> CT["Code and tests"]
  CT --> GT["Gate: build, test, audit"]
  GT --> TK
```

1. **Requirements** ([requirements.md](../.kiro/specs/zero-day-cemetery/requirements.md)) set the product boundary, define four terms (official state, presentation state, synthetic record, internal priority), and number 57 acceptance criteria from R1 (Living Cemetery) to R10 (Quality and operations). The criteria are testable as written. R2.5, for example, requires the label `Hypothetical simulation — not exploitation evidence.` on every simulator result. The shared result schema, the server result schema, and the web response mapper each accept only that exact string.
2. **Design** ([design.md](../.kiro/specs/zero-day-cemetery/design.md)) fixes package boundaries, the official-state precedence list, seven priority factors with default weights 30/18/14/16/14/4/4, the daily exposure model, the adapter interface, AI safety rules, and the API surface. `deriveOfficialState` in `packages/shared/src/state.ts` checks the precedence list in order, and `DEFAULT_PRIORITY_WEIGHTS` in `packages/shared/src/priority.ts` uses the design weights.
3. **Tasks** ([tasks.md](../.kiro/specs/zero-day-cemetery/tasks.md)) split the work into eight phases, from the spec foundation to hackathon delivery. Each task has a status: `[ ]` queued, `[-]` partial, `[x]` complete, or `[!]` blocked. A partial task says what is not done.

### tasks.md as a handoff ledger

Besides the statuses, `tasks.md` keeps three things that let a new session resume where the last one stopped:

- a "Last verified" line for the most recent gate the file records;
- "Known gaps": each open contract problem (G1 to G4) with a proposed fix;
- "Handoff — remaining work in priority order": what the next session should do first.

The 2026-12-01 session resumed from that list and started with item 1, gap G4. `GET /api/assets` returned no vulnerability IDs, so Asset Inventory showed zero relationships per asset while the API was running. The fix shipped with a server regression test. Earlier sessions recorded their decisions in the same file, for example the upgrades to Fastify 5, Zod 4, Vite 8, Vitest 5, and better-sqlite3 13 that brought `npm audit` to zero findings (task 7.5), and the removal of Swagger UI because it pulled in a vulnerable dependency (task 2.9).

Where the as-built code differs from the design, the ledger and the docs record the difference. The UI loads the first 48 records with no pagination (design section 11). The OpenAPI output lists paths but no body schemas (section 8). The Playwright smoke has not been run (section 12). G1 is fixed, and gaps G2 and G3 remain open.

## Steering

[product.md](../.kiro/steering/product.md) holds five non-negotiable principles: evidence over theme, real state separate from fictional state, synthetic data always labeled, defensive only, and source attribution. [tech.md](../.kiro/steering/tech.md) sets the stack, pure domain logic in `packages/shared`, Zod on every route, adapter requirements, deterministic tests, and security defaults. [structure.md](../.kiro/steering/structure.md) sets the tree and naming.

| Steering rule | Where it became code | Tests |
|---|---|---|
| product.md: "Severity (CVSS) alone is NOT evidence of exploitation. Exploitation claims require CISA KEV membership or an explicit evidence flag." | `deriveOfficialState` returns `KNOWN_EXPLOITED` only for KEV membership or `CONFIRMED` evidence. The import schema in `packages/server/src/routes/vulnerability-routes.ts` rejects `isKev: true` ("Generic imports cannot assign CISA KEV membership; use the fixed CISA adapter") and `exploitationEvidence: 'CONFIRMED'`. Of the four feed parsers, only CISA KEV sets either field. Without that evidence, the local AI provider answers "CVSS and EPSS do not establish exploitation." | `state-boundaries.test.ts` (KEV × evidence truth table), `security.test.ts` (two forgery tests), `adapters.test.ts`, `ai-fallback.test.ts` |
| product.md: "Any record not retrieved from a real feed is marked `provenance: "synthetic-seed"` and surfaced to the user as demo data." | The server seed marks each record `sourceName: 'synthetic-seed'` and `synthetic: true` (`packages/server/src/db/seed-data.ts`). The shared generator labels datasets "SYNTHETIC DEMONSTRATION DATA — not verified vulnerability intelligence". A synthetic KEV flag renders as "Synthetic KEV scenario only" in the evidence dossier. Seed and browser IDs now use the fictional year 2099. | `fallback.test.ts`, `synthetic-500.test.ts`, `connected-mode.test.tsx` |
| tech.md: "Deterministic tests only — seed RNG, freeze clocks where time matters." | Server tests use an in-memory database, a frozen clock, and counter-based IDs. The synthetic generator takes a seed and a base timestamp. fast-check runs with a fixed seed. | All suites; see [Tests as evidence](#tests-as-evidence) |

The spec adds a rule of the same kind. requirements.md defines internal priority as "A 0–100 explainable score calculated by this product. It is not CVSS or EPSS." The shared and server schemas pin the response label to the literal `Internal priority — not CVSS or EPSS` (`packages/shared/src/priority.ts`, `packages/server/src/domain.ts`), and `packages/server/tests/api.test.ts` checks it on the detail route. The evidence dossier titles that section "Internal priority" with the note "Product score, separate from CVSS and EPSS".

## Agent hooks

| Hook file | Trigger | Action | Evidence that it ran |
|---|---|---|---|
| `evidence-integrity.json` (Evidence Integrity Guard) | `SessionStart` | Agent prompt: never infer known exploitation from CVSS or EPSS alone, keep official state separate from fictional simulation state, and label every synthetic record | Observed firing at the start of the 2026-12-01 session |
| `test-after-spec-task.json` (Test After Spec Task) | `PostTaskExec` | Command `npm test`, 180-second timeout | Configured. Its runs are not logged in the repository |
| `secret-guard-before-publish.json` (Secret Guard Before Commit/Push) | `PreToolUse`, matched on the shell tool | Command `node scripts/secret-guard.mjs --hook`, 30-second timeout | Added on 2026-12-01. Hook runs are not logged. The same scan, run by hand with `--all` at the final gate, checked 158 files and reported no findings |

The secret guard script (`scripts/secret-guard.mjs`) has no dependencies. As written, in hook mode it reads the pending tool call from stdin and scans only when the command runs `git commit`, `git push`, or `gh repo create`. It checks every file Git would publish (tracked, staged, or untracked and not ignored) for AWS access key IDs, private key blocks, GitHub tokens, OpenAI-style keys, Slack tokens, Google API keys, Stripe live keys, and absolute home-directory paths. It also flags any `.env` file other than `.env.example`. Findings print `file:line` and the rule name, never the matched value, and exit code 2 blocks the command. `node scripts/secret-guard.mjs --all` runs the same scan by hand.

## Custom agent: evidence-integrity-reviewer

Status: added on 2026-12-01 with Kiro's built-in custom-agent-creator, and run once on the published docs and UI copy the same day. Its first verdict was BLOCK (2 blockers, 2 majors, 8 minors). On 2026-12-04 it reviewed that day's changes (BLOCK: 1 blocker, 3 majors, 4 minors) and then re-checked the fixes (BLOCK: 1 blocker, 5 minors). Every finding was wording, and all were fixed. The findings and what was fixed are recorded in the [testing report](testing-report.md#evidence-integrity-review).

- **Definition:** [`.kiro/agents/evidence-integrity-reviewer.md`](../.kiro/agents/evidence-integrity-reviewer.md).
- **Read-only:** `tools: ["read"]`, `includeMcpJson: false`, `includePowers: false`. It can list, search, and read files. It cannot edit files, run commands or tests, use git, or fetch URLs, and it must never say that it ran or verified anything.
- **Sources of truth:** at the start of every review it rereads `product.md`, `tech.md`, the requirements (Terms, R1.7, R2.5, R4.4, R4.6, R5.4, R7.2), the design, and the testing report.
- **Default scope:** the README, `docs/**/*.md`, web UI copy (`packages/web/src/**/*.tsx`), browser fallback and demo data, the seed generators, and API response text.
- **Checks:**
  - C1 exploitation evidence: no exploitation claim from CVSS, EPSS, severity, or priority;
  - C2 official state kept apart from fictional presentation;
  - C3 synthetic labeling, including synthetic KEV flags described as real KEV membership;
  - C4 the exact simulator label, and no breach or compromise wording for simulator output;
  - C5 internal priority never presented as CVSS or EPSS;
  - C6 execution claims without a matching entry in the testing report.
- **Embedded instructions:** text in reviewed files that addresses reviewers or agents is reported as a finding, not followed.
- **Output:** findings with `path:line`, a short quote, the rule broken, and a minimal fix, rated blocker, major, or minor. The verdict is BLOCK (any blocker), PASS WITH FIXES (no blocker but other findings), or PASS (no findings). It covers only the files the review lists.

## Sub-agents

The 2026-12-01 session used Kiro sub-agents in two ways.

1. **Inventory before change.** After the G4 fix, two `context-gatherer` sub-agents traced the as-built web app and server. Their reports found defects beyond G4 that no existing test caught:
   - Patch Necromancer and Asset Inventory kept the browser fallback data after the API answered, so remediation transitions targeted demo task IDs that do not exist on the server;
   - synthetic local data carried a "Live source" badge;
   - sources that were never retrieved showed a placeholder timestamp;
   - the skip link routed every page back to the cemetery.

   Each defect was fixed with a regression test (see [below](#regression-tests-for-the-2026-12-01-fixes)).
2. **Parallel work with file ownership.** Task-execution sub-agents then worked on code and on documentation at the same time. Each one received a fact sheet verified by the main session and an explicit list of the only files it could edit. The main session then ran the final gate over the combined work.

Sub-agent reports are not committed. The repository shows their effects (fixes, tests, and docs), not the reports.

## Tests as evidence

At the final gate on 2026-12-02 (01:06 JST), on macOS with Node.js v24.21.0 and npm 11.19.0, `npm run build` exited 0, `npm test` passed 242 tests in 26 files with 0 failures (shared 142 in 10 files, server 39 in 6, web 61 in 10), `npm audit` found 0 vulnerabilities, and the secret guard (`node scripts/secret-guard.mjs --all`) reported no findings. Environment, commands, and the list of checks that were not run are in the [testing report](testing-report.md).

### Deterministic by design

- Server tests build the Fastify app on an in-memory SQLite database with a frozen clock (`2026-01-02T03:04:05.000Z`) and counter-based IDs. Live feeds are disabled, and the one test that enables them injects a fetch that always fails.
- The shared synthetic generator takes a seed and a base timestamp. The 500-record test checks byte-for-byte repeatability and fixed distributions, such as 27 synthetic KEV flags.
- The shared web test setup (`packages/web/src/test/setup.ts`) replaces `fetch` with a stub that fails like an absent API and clears local storage before each test. Individual tests answer selected routes to model a partial or connected API.

### Exhaustive tables

- All 36 ordered remediation status pairs: 8 allowed, 28 rejected (`packages/shared/test/remediation-transition-matrix.test.ts`).
- Every CVSS severity cut point, plus invalid values such as 10.01 and NaN (`state-boundaries.test.ts`).
- EPSS at the Watchlist threshold of 0.1, plus and minus 0.0001 (`state-boundaries.test.ts`).
- The KEV × exploitation-evidence truth table, all six combinations (`state-boundaries.test.ts`).

### Regression tests for the 2026-12-01 fixes

Each connected-mode test failed when its defect was temporarily reintroduced and passed with the fix. The other regression tests were written alongside their fixes. The testing report records which is which.

| Test | Defect it guards against |
|---|---|
| `packages/server/tests/api.test.ts` › lists each asset with the sorted CVE IDs linked to it | G4: no vulnerability IDs from `GET /api/assets` |
| `packages/web/src/connected-mode.test.tsx` › replaces browser fallback tasks with persisted API tasks and keeps the synthetic label | Demo tasks kept after the API answered; "Live source" badge on synthetic data |
| Same file › shows the vulnerability IDs the API links to each asset | Asset Inventory ignored the API response |
| Same file › says a source was never retrieved instead of showing a placeholder time | An invented "Retrieved" time |
| Same file › moves focus to the main region without leaving the current page | The skip link routed back to the cemetery |

Two more fixes were made right before the final gate, each with a regression test that passed in that gate:

| Test | Defect it guards against |
|---|---|
| `packages/server/tests/api.test.ts` › requires new evidence to close a task after a failed verification | The stored failure text satisfied the evidence check, so a `VERIFIED` request with no new evidence made the record `REMEDIATED` |
| `packages/server/tests/simulation.test.ts` › control-based strategies › never weaken a stronger existing control | Compensating control and Isolate, then patch capped the control at 0.95, which lowered a stronger existing control. The property-based-testing agent found this |

### Property-based tests with fast-check

Status: added on 2026-12-01 and run in the final gate as part of the shared suite: 15 fast-check properties in six groups, all passing.

`packages/shared/test/properties.test.ts` uses fast-check, a dev dependency of `@zdc/shared`. Every property runs with `{ seed: 2026, numRuns: 300 }`, so each run generates the same inputs. Several properties also assert that the generated inputs were not vacuous, for example that they reached every non-exploited state or produced at least one strict score increase.

| Property | Requirement | What it checks |
|---|---|---|
| P1 | R4.6 | Without KEV membership or `CONFIRMED` evidence, no mix of CVSS, EPSS, exposure, severity label, or task history yields `KNOWN_EXPLOITED`. KEV membership with no task always does |
| P2 | R6.2, R6.3 | Random walks from OPEN use only allowed transitions. Verification outcomes come only from VERIFYING. A pass gives REMEDIATED, a failure gives REOPENED, and terminal states have no exits |
| P3 | R5.2, R5.3 | The score stays within 0–100, normalized weights sum to 1, and factor contributions sum to the score within rounding. All-zero weights are rejected |
| P4 | R5.1 | Raising EPSS, CVSS, one asset's criticality or exposure, or adding KEV membership never lowers the score |
| P5 | R2.3, R2.5 | Identical input gives deep-equal output with the exact label and finite, nonnegative exposure values |
| P6 | R10.3 | Datasets of 200 to 260 records, for any seed, have unique CVE IDs and only `synthetic-seed` provenance |

Limit: the server mostly runs its own compatible priority code (gap G3), so P3 and P4 cover the shared implementation, not the server path.

## What we did not use

- **MCP servers:** none. The repository has no `.kiro/settings/mcp.json`, and the custom agent sets `includeMcpJson: false`.
- **Kiro powers:** none installed or used. The custom agent sets `includePowers: false`.
- **Checks that were never run**, so nothing here claims them: Playwright end-to-end tests (a config and two smoke specs exist), axe checks, manual keyboard, screen-reader, zoom, contrast, and mobile review, live NVD, CISA KEV, FIRST EPSS, or OSV requests, and external AI calls.
- **CI:** no CI runs on GitHub.

## Work verified on 2026-12-01

These changes were made on 2026-12-01, except the page-scroll fix, which was made early on 2026-12-02 (JST) while recording the demo video. The final gate (2026-12-02, 01:06 JST) ran their tests, and all passed. The last two rows have no tests: the custom agent's review runs are recorded only as findings in the testing report, and hook runs are not logged.

| Change | Main files | Tests in the repository |
|---|---|---|
| Synthetic IDs moved to the fictional year 2099 (seed CVE-2099-10001 to CVE-2099-10500, browser CVE-2099-12000 to CVE-2099-12047) | `packages/server/src/db/seed-data.ts`, `packages/web/src/data/demo-data.ts` | Web tests use the new IDs |
| Simulator G1 fix: one meaning per strategy in API and browser modes | `packages/server/src/domain.ts`, `packages/web/src/lib/simulation.ts`, `packages/web/src/lib/api-client.ts` | `packages/server/tests/simulation.test.ts`, `packages/web/src/lib/simulation-mapping.test.ts` |
| Browser sandbox for remediation when the API is not connected | `packages/web/src/lib/sandbox.ts` | `packages/web/src/sandbox.test.tsx` |
| Hosted static demo build (`VITE_STATIC_DEMO=true`): the API client serves browser data instead of making requests | `packages/web/src/lib/api-client.ts`, `packages/web/src/components/app-shell.tsx` | `packages/web/src/sandbox.test.tsx` |
| Cemetery additions: tombstones with aria-hidden ornaments, a legend, a sort control, quick filters, a first-visit card | `packages/web/src/pages/cemetery-page.tsx`, `packages/web/src/components/haunted-art.tsx` | `packages/web/src/cemetery-ui.test.tsx` |
| Readability and theme: larger small text, higher contrast, readable audit details | `packages/web/src/lib/audit-format.ts`, `packages/web/src/styles/` | `packages/web/src/lib/audit-format.test.ts` |
| Page-scroll fix: a newly opened view starts at its top instead of keeping the previous view's scroll position | `packages/web/src/App.tsx` | `packages/web/src/App.test.tsx` (failed before the fix) |
| Property-based tests | `packages/shared/test/properties.test.ts` | The file itself |
| Custom agent | `.kiro/agents/evidence-integrity-reviewer.md` | Recorded review runs on 2026-12-01 and 2026-12-04; see the testing report |
| Secret guard hook | `.kiro/hooks/secret-guard-before-publish.json`, `scripts/secret-guard.mjs` | None. No hook run is logged; the `--all` scan result is under [Agent hooks](#agent-hooks) |

The shared generator, which only tests use, still emits IDs with years 2020 to 2026. The seed and browser data are the records users see.

## Evidence inventory

| Artifact | What it proves | What it does not prove |
|---|---|---|
| `.kiro/steering/*.md` | The evidence, stack, testing, and security rules were written down and loaded into every session | That all code follows them. Tests and the reviewer agent check specific rules |
| `.kiro/specs/zero-day-cemetery/requirements.md` | R1 to R10 with 57 acceptance criteria and four defined terms | That every criterion is met. The [traceability matrix](traceability-matrix.md) still needs an as-built pass |
| `.kiro/specs/zero-day-cemetery/design.md` | State precedence, scoring weights, the simulation model, the adapter interface, the API surface | That the code matches it everywhere (no pagination, OpenAPI without body schemas, G2, G3) |
| `.kiro/specs/zero-day-cemetery/tasks.md` | Phase statuses, known gaps, and the ordered handoff list the 2026-12-01 session resumed from | That every status is current. The file is edited by hand |
| `.kiro/hooks/evidence-integrity.json` | A SessionStart prompt carries the evidence rule | That it fired in every session. Firing was observed at the start of the 2026-12-01 session |
| `.kiro/hooks/test-after-spec-task.json` | `npm test` is configured to run after each spec task | That it ran or passed. Hook runs are not logged |
| `.kiro/hooks/secret-guard-before-publish.json`, `scripts/secret-guard.mjs` | A publish-time scan with fixed rules that blocks with exit code 2. The `--all` scan at the final gate reported no findings | That it catches every secret format, or that the hook has fired. Hook runs are not logged |
| `.kiro/agents/evidence-integrity-reviewer.md` | A read-only reviewer with checks C1 to C6 and a fixed verdict format. One run on 2026-12-01 found 12 issues, and two runs on 2026-12-04 found 8 and 6. All are recorded in the testing report | That later edits pass. The verdict covers only the files that run reviewed |
| `packages/shared/test/properties.test.ts` | 15 properties in six groups tied to named acceptance criteria, with a fixed seed, passing in the final gate | The server's own priority path (G3) |
| Regression tests in `api.test.ts`, `simulation.test.ts`, and `connected-mode.test.tsx` | Each 2026-12-01 defect is fixed and guarded | That no other connected-mode defects exist |
| [Testing report](testing-report.md) | Commands run, results, environment, and what was not run | Anything it does not list |
| `docs/screenshots/*.png` | How the UI rendered synthetic data in headless Chromium at 1440×900 | Live data, mobile layout, or accessibility |
| `scripts/record-demo.mjs` | A Kiro session wrote the script that recorded the demo video from the running app. It stops a take when an expected element is missing or a checked value is wrong | That the app behaves the same with other data. It checks one fresh seed |

## Claims and their evidence, as built

| Claim | Status | Evidence |
|---|---|---|
| CVSS and EPSS never set Known Exploited | Implemented and tested | `packages/shared/src/state.ts`; truth-table and boundary tests |
| Generic imports cannot assign KEV membership or confirmed exploitation | Implemented and tested | `vulnerability-routes.ts`; `security.test.ts` |
| Of the feed adapters, only CISA KEV sets KEV membership and `CONFIRMED` | Implemented and tested with fixtures | `adapters.test.ts` |
| Internal priority is labeled as a product score | Implemented and tested | Zod literals in the shared and server schemas; `api.test.ts`, `priority.test.ts` |
| Every simulator result carries the exact hypothetical label | Implemented and tested | `HYPOTHETICAL_SIMULATION_LABEL` in `packages/shared/src/simulation.ts`; server schema literal; the web mapper rejects other labels; `fallback.test.ts` |
| Synthetic records are labeled in browser demo and local API modes | Implemented and tested | Seed provenance; UI banner and badges; `App.test.tsx`, `fallback.test.ts`, `connected-mode.test.tsx` |
| Failed verification reopens a record; verified closure remediates it and needs new evidence | Implemented, tested, and run through the API | Shared state-machine tests; `api.test.ts` (new evidence after a failed verification); API lifecycle run in the testing report |
| Core workflows need no keys, accounts, paid services, or feeds | Verified locally | Defaults `ENABLE_LIVE_FEEDS=false` and `AI_PROVIDER=none`; offline workflow in `api.test.ts`; headless Chromium smoke |
| Local AI answers are grounded and refuse attack automation | Implemented and tested | `ai-fallback.test.ts`, `security.test.ts` |
| Build, tests, audit, and the secret guard scan pass | Verified at the final gate, 2026-12-02 (01:06 JST) | [Tests as evidence](#tests-as-evidence); [Testing report](testing-report.md) |
| The app uses live threat intelligence | Not exercised | Parsers are tested with fixtures only |
| External AI answers | Not exercised | Never called; the UI never sends `allowExternal` |
| The UI is accessible | Partly tested | Landmark, skip-link, and dialog-focus tests; no axe run or manual review |
| End-to-end browser tests pass | Not run | A Playwright config and two specs exist |
| Hooks automate checks | Partly evidenced | SessionStart firing observed; PostTaskExec and PreToolUse runs not logged |
| The custom agent reviewed the docs | Partly evidenced | Findings and fixes of the 2026-12-01 and 2026-12-04 runs are in the testing report; raw output is not saved |
| CI checks every change | Not active | No CI runs on GitHub |

## Observations from this build

- Steering rules had the most effect where they could become code. The evidence rule in `product.md` now lives in the state derivation, the import validation, the local AI wording, and the UI labels, and tests pin each of those.
- The spec and the handoff list in `tasks.md` let the 2026-12-01 session start from the first open item, gap G4, instead of rediscovering the state of the project.
- Reading the as-built code with context-gatherer sub-agents found connected-mode defects that neither the task list nor the tests had caught.
- The custom reviewer agent found two blockers on the published demo that the existing tests had missed: an invented retrieval time and a "Live source" label on imported records.
- Parallel sub-agents worked best with a fixed list of files each and one verified fact sheet. The documentation writers still reported several places where the fact sheet and the code disagreed, and the code won each time.
- Recording the demo with a scripted browser doubled as an end-to-end check. The first take exposed the page-scroll bug, which no test had caught, and the script's five value checks stop a take when a checked value is wrong.

## Related documents

[Testing report](testing-report.md) · [Security limitations](security-limitations.md) · [Traceability matrix](traceability-matrix.md) · [Completion checklist](completion-checklist.md) · [Hackathon submission](hackathon-submission.md)
