# Requirements Traceability Matrix

## Status and method

This matrix maps every acceptance criterion in the approved requirements to its design location, implementation target, planned verification, and current evidence status.

Status values:

- **DESIGNED:** covered by requirements/design/docs; application behavior is not implemented.
- **DOCUMENTED:** the documentation deliverable itself exists; this does not imply application completion.
- **VERIFIED:** reserved for implementation plus recorded passing evidence. No row currently has this status.

The current repository has no `packages/` workspaces or tests. Unless a row is specifically a documentation deliverable, its current status is **DESIGNED**.

## R1 — Living Cemetery

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R1.1 | Every loaded vulnerability is a keyboard-focusable gravestone | Architecture: accessibility; User manual: Cemetery | `web` cemetery grave button | Component role/tab/Enter/Space test; keyboard E2E over loaded page | DESIGNED |
| R1.2 | Grave visually encodes CVSS, EPSS, KEV, evidence, exposure, remediation | Architecture: evidence planes; User manual: Understand a gravestone | `web` grave view model/component | Fixtures covering each signal and visual/text state | DESIGNED |
| R1.3 | Exact values in text/labels/tooltips/detail; color not sole signal | Architecture: accessibility; API full record | `web` grave/detail/design tokens | Accessible-name/text assertions; contrast and color-independent manual review | DESIGNED |
| R1.4 | Search CVE; filter severity, vendor, product, date, exploitation | API `GET /api/vulnerabilities`; User manual | `server` list query + `web` filters | Route parameter tests, SQL binding tests, UI filter/E2E tests | DESIGNED |
| R1.5 | Detail shows assets, relationships, provenance/time, priority, remediation | API full record; Architecture domain model | `server` detail service/repo + `web` panel | Contract fixture and component/E2E content assertions | DESIGNED |
| R1.6 | Responsive, keyboard, contrast, reduced motion | Architecture and User manual accessibility sections | `web` shell/components/settings | Desktop/mobile Playwright; axe-style automation; manual keyboard/contrast/motion review | DESIGNED |
| R1.7 | Official states and fictional animation in separate labeled regions | Architecture evidence planes; README integrity table | `shared` view schema + `web` layout | DOM region/label test; screenshot/manual wording review | DESIGNED |

## R2 — Zombie Outbreak Simulator

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R2.1 | Local/synthetic records only; no scanning or exploitation | Architecture simulation; Threat model boundary | `shared` simulator + `server` route | No-network unit/integration test; code review for outbound capability | DESIGNED |
| R2.2 | Inputs include delay, exposure, criticality, controls, strategy | API `POST /api/simulations`; User manual | Shared input schema + web form | Boundary/schema tests and form test for every input | DESIGNED |
| R2.3 | Pure deterministic function; same input, same output | ADR-006; Architecture simulation | `shared` pure simulation function | Repeat/property test with fixed clock and serialized domain output | DESIGNED |
| R2.4 | Affected systems, impact, trajectory, remediation time, alternative | API simulation response; Demo storyboard | Shared result schema + web comparison | Snapshot/property tests and E2E showing at least one alternative | DESIGNED |
| R2.5 | Every result has fixed hypothetical-not-evidence label | API and User manual exact phrase | Shared result constant + web/report renderers | Unit/API/UI/export exact-label assertions | DESIGNED |

## R3 — AI Gravedigger

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R3.1 | Explain CVE/CVSS/EPSS/KEV/impact/priority/gaps/mitigations/checklists/executive summary | AI design; API modes; User manual | Shared grounded context + server providers + web modes | Local-provider golden tests for every topic/audience | DESIGNED |
| R3.2 | Provider interface supports optional external LLMs | ADR-008; Architecture containers | `server/ai` interface/adapters | Contract test with fake provider; configured-provider integration smoke | DESIGNED |
| R3.3 | Deterministic local provider works without key/network | ADR-001/008; Installation offline setup | `server/ai` local provider | Block network/clear keys; test every mode and stable output | DESIGNED |
| R3.4 | Untrusted text treated as delimited data, cannot alter behavior | Threat model T15; API AI route | Context builder and provider orchestrator | Prompt-injection fixtures; assert fixed mode/no tools/no secret disclosure | DESIGNED |
| R3.5 | External statements include attribution and retrieval timestamps | Data sources provenance; API citations | Grounded context/citation post-processor | Response schema and fixture tests for source URL/time | DESIGNED |
| R3.6 | State uncertainty/missing evidence; do not fabricate | API response; User manual | Local templates + external output guard | Missing-field fixtures and hallucination/unsupported-claim review | DESIGNED |

## R4 — Threat Intelligence Engine

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R4.1 | Adapters for NVD, CISA KEV, FIRST EPSS, OSV where applicable | Data sources catalog; Architecture adapters | `server/adapters/*` | Source-specific valid fixture tests and registry inventory test | DESIGNED |
| R4.2 | Validate, timeout, rate-limit, bounded retry, cache | ADR-005; Threat model; Data sources retrieval | Shared `FetchContext`, source schemas, cache | Malformed/oversized/timeout/retry/token/cache tests with fake clock | DESIGNED |
| R4.3 | Retain source URL/name/ID and retrieval/update times | Data sources normalized provenance; API schema | Shared provenance schema + DB tables | Parser/repository/API/UI/export round-trip tests | DESIGNED |
| R4.4 | Offline with labeled synthetic and cached live data | ADR-001/011; Installation offline setup | Seed generator, cache, health service, UI badges | Network-blocked E2E; stale cache; synthetic label assertions | DESIGNED |
| R4.5 | Live feeds opt-in; failure does not block local work | `.env.example`; Data sources failure behavior | Server config/refresh orchestration | Disabled-no-request test; partial failure and local workflow E2E | DESIGNED |
| R4.6 | Never derive known exploited from CVSS/EPSS alone | Architecture state derivation; evidence hook | Shared official-state derivation | Truth-table/property tests and UI wording tests | DESIGNED |
| R4.7 | Refresh via API and schedulable documented command | API refresh; Data sources/Installation CLI contract | Server route + `intelligence:refresh` script | Route tests, CLI exit/status/lock test, scheduler smoke | DESIGNED; COMMAND DOCUMENTED |

## R5 — Prioritization Engine

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R5.1 | Consider exploitation, EPSS, CVSS, criticality, exposure, remediation, controls | Architecture score table; ADR-007 | `shared` scoring function/schema | One-factor and mixed-factor unit/property tests | DESIGNED |
| R5.2 | Configurable nonnegative weights; server normalizes | API prioritize/settings | Shared validation + server settings/service | Negative/nonfinite/zero-total tests; arbitrary positive-total normalization | DESIGNED |
| R5.3 | Output 0–100, category, every contribution | API priority result | Shared result schema | Bounds property; factor completeness; category boundaries | DESIGNED |
| R5.4 | Visibly distinguish internal priority from CVSS/EPSS | README integrity; User manual numeric signals | Web labels/detail/report columns | Exact-label DOM and export tests; manual screenshot review | DESIGNED |
| R5.5 | Missing values predictable and explained | Architecture score; API result | Shared missing-value policy | Missing-each/all fixture tests and explanation assertions | DESIGNED |

## R6 — Patch Necromancer

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R6.1 | Assign vulnerabilities/assets; tasks have owner, due date, notes, status | Domain ER model; API remediation; User manual | DB/repositories/routes/web board | Create/list/detail integration and E2E workflow | DESIGNED |
| R6.2 | Shared state machine enforces valid transitions | Architecture state diagram; API transition table | `shared` state machine + server service | Every valid/invalid edge table test; route conflict test | DESIGNED |
| R6.3 | Verification success permits remediation; failure reopens | Architecture state precedence; Demo storyboard | Shared derivation + transaction service | Failure/restart/success tests; all-active-assignment test | DESIGNED |
| R6.4 | Record controls and verification evidence | Domain model; API schemas | DB/repositories/forms | Validation/persistence/round-trip tests; no secret fixture | DESIGNED |
| R6.5 | Every mutation appends audit event | ADR-012; Threat model T21 | Transactional application services/audit repo | Mutation inventory test; rollback atomicity; redaction test | DESIGNED |
| R6.6 | Safe JSON/CSV; no spreadsheet formula injection | API reports; Security limitations | Report service/serializer | Dangerous prefix, whitespace, quote, delimiter, newline tests | DESIGNED |
| R6.7 | Compare cemetery before/after planned/completed remediation | User manual Reports; Demo storyboard | Report/dashboard services + web comparison | Seeded E2E before/after snapshots and labels | DESIGNED |

## R7 — Ghost Comedy Engine

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R7.1 | Deterministic reactions to risk, overdue, remediation, missing evidence | ADR-002; Testing report | `shared` commentary function | Golden/property tests for each trigger and same input | DESIGNED |
| R7.2 | Never mock victims, celebrate incidents, or imply unverified exploitation | Product constraints; User manual | Curated templates and tests | Prohibited-language review and adversarial fixture tests | DESIGNED |
| R7.3 | Globally disable commentary | API settings; User manual | Settings persistence + web conditional render | Settings integration/E2E persistence test | DESIGNED |
| R7.4 | Critical operational info remains when humor off | ADR-010; Demo storyboard | Separate operational/commentary regions | DOM comparison and keyboard E2E with humor off | DESIGNED |

## R8 — Assets, reports, and settings

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R8.1 | Asset view: criticality, environment, owner, exposure, controls, vulnerability count | API asset schema; User manual | Asset repo/routes/pages | API round-trip and inventory component/E2E tests | DESIGNED |
| R8.2 | Metrics, source freshness, audit, remediation outcomes | API dashboard/status/audit; User manual Reports | Server aggregates + web dashboards | Seeded aggregate tests and report E2E | DESIGNED |
| R8.3 | Settings manage weights, motion, humor, live-feed preference | API settings; User manual | Settings schema/repo/page | Boundary and UI tests for each field | DESIGNED |
| R8.4 | Settings persist locally | ADR-001/004; API PATCH settings | SQLite settings repository | Restart persistence integration/E2E test | DESIGNED |

## R9 — Security

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R9.1 | Validate external/import/API data with explicit size limits | Threat model T01/T04/T08; API limits | Zod schemas, Fastify limits, bounded fetch/import | Boundary/fuzz-style malformed, oversized, deep/count tests | DESIGNED |
| R9.2 | SQL uses parameter binding | ADR-004; Threat model T02 | Typed SQLite repositories | Code review plus injection tests across query/mutation paths | DESIGNED |
| R9.3 | Secrets from env only; never client/log | Installation variables; Security limitations | Server config/redaction/logging | Canary-secret response/log/audit/bundle/AI tests | DESIGNED |
| R9.4 | Rate limit, safe errors, CORS, headers, audit | Architecture security; API conventions | Fastify plugins/error/audit services | Header/CORS/rate/error/audit integration tests | DESIGNED |
| R9.5 | If enabled, import bounded JSON/CSV only, reject executable, store no binary | API import says initial JSON only; Security limitations | Import parser/service | Media type, extension/content, body/record, no-file-storage tests | DESIGNED |
| R9.6 | Escape untrusted rendering; no `dangerouslySetInnerHTML` | Threat model T03; Security limitations | React components/lint/static rule | Hostile fixture render tests and repository search/static check | DESIGNED |
| R9.7 | Dependency audit and limitations documented | Security limitations; Testing report | Release workflow | `npm audit` artifact and risk review | DOCUMENTED; AUDIT PENDING |

## R10 — Quality and operations

| ID | Acceptance criterion | Design / documentation | Implementation target | Planned evidence | Status |
|---|---|---|---|---|---|
| R10.1 | Core local workflows work without paid services | ADR-001/008/011; Installation | Whole application | Network-blocked offline E2E using local AI and seed | DESIGNED |
| R10.2 | Automated coverage across required domain/server/web behaviors | Testing report suite plan | Shared/server/web test suites | Recorded `npm test` plus test inventory/coverage report | DESIGNED; TESTS ABSENT |
| R10.3 | At least 200 labeled synthetic vulnerability/asset combinations | Data sources synthetic section; Testing report fixture acceptance | Shared deterministic generator + seed | Count/schema/provenance/reproducibility/distribution tests | DESIGNED; FIXTURES ABSENT |
| R10.4 | Repository includes full required documentation set | README Documentation table; all files under `docs/` | Documentation | File/link/content review and version-control scope check | DOCUMENTED |
| R10.5 | Production build completes after clean dependency install | Installation and Testing report | Workspace build/release workflow | Fresh checkout `npm ci` then `npm run build`, exit 0 and artifacts | DESIGNED; BUILD NOT RUN |

## Documentation deliverable coverage

| Required artifact | File | Present | Review/execution caveat |
|---|---|---:|---|
| README | `README.md` | Yes | Describes design-stage status |
| Architecture | `docs/architecture.md` | Yes | Target, not as-built |
| Decisions / ADRs | `docs/decisions.md` | Yes | Accepted at design level |
| Threat model | `docs/threat-model.md` | Yes | Controls unimplemented |
| Data sources | `docs/data-sources.md` | Yes | Official URLs; adapters untested |
| API specification | `docs/api.md` | Yes | Proposed; no served API/OpenAPI |
| Installation | `docs/installation.md` | Yes | Current application installation blocked |
| User manual | `docs/user-manual.md` | Yes | Intended UI/workflows |
| Security limitations | `docs/security-limitations.md` | Yes | Current and residual limitations explicit |
| Testing report | `docs/testing-report.md` | Yes | All execution outcomes pending |
| Submission draft | `docs/hackathon-submission.md` | Yes | Placeholders and status gate retained |
| Video storyboard | `docs/demo-storyboard.md` | Yes | Recording blocked on implementation/validation |
| Kiro evidence | `docs/kiro-development-evidence.md` | Yes | Separates configured intent from execution |
| Traceability | `docs/traceability-matrix.md` | Yes | This matrix; no verified app rows |
| Completion checklist | `docs/completion-checklist.md` | Yes | Current blockers remain unchecked |

## Cross-cutting evidence gates

A requirement row may move to **VERIFIED** only when:

1. implementation exists at the named target;
2. schema/domain/security review confirms the intended boundary;
3. planned positive, negative, boundary, and failure tests pass;
4. the exact commit, command, environment, and result appear in the testing report or linked artifact;
5. user-visible terminology preserves official/synthetic/simulated/internal distinctions; and
6. known residual risks are recorded rather than hidden.

Documentation presence alone cannot verify a runtime criterion.