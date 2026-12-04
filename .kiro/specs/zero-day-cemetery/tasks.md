# Zero-Day Cemetery — Implementation Tasks

Statuses: `[ ]` queued, `[-]` partial, `[x]` complete, `[!]` blocked.

**Last verified (2026-12-02 01:06 JST, local, offline):** `npm run build` PASS · `npm test` 242/242 PASS in 26 files (shared 142, server 39, web 61) · `npm audit` 0 vulnerabilities · `node scripts/secret-guard.mjs --all` clean. Published: https://github.com/HY3YH/zero-day-cemetery and https://hy3yh.github.io/zero-day-cemetery/ (live demo verified in a browser). Evidence: `docs/testing-report.md`.

## Phase 1 — Spec and engineering foundation

- [x] 1.1 Create product, technical, and structure steering files.
- [x] 1.2 Write requirements with testable acceptance criteria.
- [x] 1.3 Write architecture and detailed design.
- [x] 1.4 Create workspace/package skeleton, lockfile, and shared tooling.
- [x] 1.5 Add Kiro hooks: SessionStart evidence-integrity guard, PostTaskExec test run, PreToolUse secret guard before `git commit`, `git push`, and `gh repo create` (`scripts/secret-guard.mjs`).
- [x] 1.6 Add the custom agent `evidence-integrity-reviewer` (`.kiro/agents/`): read-only review of docs and UI copy against the steering rules.

## Phase 2 — Shared domain and backend

- [x] 2.1 Define Zod schemas and TypeScript domain types (`packages/shared/src/schemas.ts`).
- [x] 2.2 Implement CVE validation, evidence-based official state, and remediation state machine.
- [x] 2.3 Implement explainable priority scoring (see known gaps G2/G3).
- [x] 2.4 Implement deterministic outbreak simulation in shared.
- [x] 2.5 Implement deterministic ghost commentary and AI fallback engines.
- [x] 2.6 Generate labeled synthetic combinations. Seed and browser records use the fictional year 2099 (CVE-2099-…), so they cannot be mistaken for real CVEs.
- [-] 2.7 SQLite schema, typed repository, seed command. Not done: versioned migrations.
- [x] 2.8 Fastify security shell: Helmet/CSP, CORS allowlist, rate limits, body limits, correlation IDs, safe errors, audit log, bearer-token gate for non-loopback binds.
- [x] 2.9 API routes; OpenAPI JSON served at `/documentation` (Swagger UI removed: vulnerable dependency).

## Phase 3 — Threat intelligence

- [x] 3.1 Adapter interface, bounded fetch (HTTPS host allowlist, timeouts, size caps, retries, per-source spacing), cache with SHA-256 digest and 7-day staleness cap.
- [x] 3.2 NVD adapter. - [x] 3.3 CISA KEV adapter. - [x] 3.4 FIRST EPSS adapter. - [x] 3.5 OSV adapter.
- [x] 3.6 Refresh orchestration, provenance merge, source health, offline/disabled mode.
- [x] 3.7 Fixture tests for parsers and contained network failure.

## Phase 4 — Living Cemetery UI

- [x] 4.1 App shell and Kiroween theme: night purple, pumpkin orange for urgent priority, spectral green; readability pass (larger small text, higher contrast).
- [x] 4.2 Tombstone graves with aria-hidden state ornaments, "Priority NN/100" badges, and the "How to read a grave" legend.
- [-] 4.3 Search, filters, quick filters, "Sort graves by", keyboard navigation, reduced motion. Not done: pagination (first 48 graves only).
- [x] 4.4 Evidence dossier drawer (focus trap, Escape restores focus, provenance, priority breakdown).
- [x] 4.5 Overview metrics, first-visit "Three things to try" card, threat-intelligence source panel.

## Phase 5 — Simulation, AI, and remediation

- [x] 5.1 Simulator: G1 fixed. One meaning per strategy in API and browser modes; the selected strategy's days and trajectory are shown against the baseline.
- [x] 5.2 AI Gravedigger: modes, citations, uncertainty, deterministic fallback; external AI requires per-request `allowExternal` and receives pseudonymized context.
- [x] 5.3 Patch Necromancer: API-persisted transitions; each verification outcome needs new evidence; browser sandbox with the same rules when the API is not connected.
- [-] 5.4 Asset inventory: `GET /api/assets` returns `vulnerabilityIds` (G4 fixed). Not done: assignment and control edits are browser previews.
- [x] 5.5 Ghost Comedy: dynamic, deterministic, disableable commentary on the cemetery.

## Phase 6 — Polish, reports, accessibility

- [x] 6.1 Fog, glow, grave ornaments, moon and fence silhouettes, with reduced-motion support.
- [x] 6.2 Reports, readable audit details, minimized JSON/CSV exports, before/after projection.
- [x] 6.3 Settings for weights, feeds, humor, motion; synchronized to the server.
- [-] 6.4 Accessibility. Done: landmarks, skip link, dialog focus management, keyboard grid, computed contrast checks. Not done: manual screen-reader, zoom, and device review; axe.
- [x] 6.5 Empty, loading, failure, offline, and stale-data states.

## Phase 7 — Automated validation

- [x] 7.1 Shared domain tests (142, incl. the 36-pair transition matrix and 15 fast-check properties with seed 2026).
- [x] 7.2 Server tests (39, incl. security regressions and simulation semantics).
- [-] 7.3 Web tests (61). Not done: Playwright smoke-spec and axe runs.
- [x] 7.4 Run all tests and production builds.
- [x] 7.5 Dependency audit: 0 known vulnerabilities.

## Phase 8 — Hackathon delivery

- [x] 8.1 README, installation guide, and user manual rewritten to the as-built state.
- [x] 8.2 Architecture, ADRs (incl. ADR-013), threat model, sources, API docs, limitations updated to as-built.
- [x] 8.3 Testing report updated with real results; traceability matrix rewritten as built (57 criteria: 17 verified, 36 partial, 4 implemented).
- [x] 8.3a Evidence-integrity review with the custom agent: first verdict BLOCK (2 blockers, 2 majors, 8 minors); 10 findings fixed, 2 minor findings open (see testing report).
- [x] 8.4 Hackathon submission draft, 2:50 demo storyboard, blog draft, social posts.
- [x] 8.5 Kiro development evidence and completion checklist.
- [x] 8.6 Public repository (MIT) and static GitHub Pages demo with a browser sandbox.
- [x] 8.7 Demo video recorded by `scripts/record-demo.mjs` and published on YouTube as Public (2:52): https://youtu.be/S1yu_G6DmBk.
- [x] 8.8 Devpost form filled in and submitted on 2026-12-04 (JST), Costume Contest, with the Social Blitz and Bonus Blog prizes: https://devpost.com/software/zero-day-cemetery.

## Known gaps (documented, not hidden)

- **G1 Simulator strategy mapping.** Fixed 2026-12-01.
- **G2 Priority categories.** Thresholds differ: shared 25/50/75 (`LOW..CRITICAL`) vs server/web 35/60/80.
- **G3 Server compatibility layer.** `packages/server/src/domain.ts` plus `src/shared-compat.d.ts` erase shared types; server priority usually runs its compatibility path.
- **G4 Assets in connected mode.** Fixed 2026-12-01. Assignment and control edits still have no API endpoints.
- **G5 Web copies of domain rules.** `@zdc/web` does not import `@zdc/shared`; the browser fallback and sandbox repeat the rules, and the sandbox derives official state in a slightly different order than the server.
- **G6 Scale.** The UI loads the first 48 records; no pagination or server-side search.
- **G7 Operations.** No schema migrations; no refresh overlap lock; the UI's 2-second client timeout misreports long refreshes.
- **G8 Errors.** Some framework-level 4xx errors (malformed JSON, rate-limit ban) return 500; a same-status PATCH (notes only) returns 409.
- **G9 Validation not run.** Playwright smoke specs, axe, manual accessibility review, live feeds, external AI.
- **G10 CI.** Workflows exist locally in `.github/workflows/` but are not pushed: the publishing token lacks the `workflow` scope.
- **G11 Browser demo states.** The 48 browser records keep fixed official states, so a record with an active demo task (for example CVE-2099-12000 with task-001) shows its evidence state instead of Remediation In Progress until a sandbox change derives it.
- **G12 Priority band wording.** The internal priority band "High" reuses a CVSS severity word, and the dossier's severity badge is not prefixed with "CVSS" (reviewer finding F10).

## Handoff — remaining work in priority order

1. Until winners are announced, leave the repository, the video, the live demo, and the linked posts unchanged. Devpost warns that changes after the deadline can affect eligibility. Keep building in a fork.
2. Done on 2026-12-04 (JST): the video is public, and the Devpost submission is in with both bonus prize entries.
3. Optional, after judging: `gh auth refresh -s workflow`, then commit `.github/workflows/` to enable CI.
4. G2 then G3: one set of priority thresholds, then remove the server compatibility layer.
5. Run the Playwright smoke and axe; do a manual keyboard, screen-reader, zoom, and contrast review.
6. Pagination with server-side search beyond the first 48 records.
