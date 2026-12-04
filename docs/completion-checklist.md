# Completion checklist

`[x]` means direct evidence exists in the code, the tests, or the final test gate (2026-12-02, 01:06 JST). `[ ]` means a gap or pending work. Evidence details are in the [testing report](testing-report.md), [security limitations](security-limitations.md), and [Kiro development evidence](kiro-development-evidence.md).

## Current verdict

- **Offline local demo:** ready, with the gaps below disclosed. Build, tests, audit, and the secret guard scan passed at the final gate (2026-12-02, 01:06 JST).
- **Hosted static demo:** published as a browser-only build with synthetic data only (see [Publishing](#publishing)).
- **Hackathon submission:** submitted on Devpost on 2026-12-04 (JST) in the Costume Contest category, with the Social Blitz and Bonus Blog prizes: <https://devpost.com/software/zero-day-cemetery>.
- **Not ready** for internet exposure or real vulnerability data without the steps in [Installation](installation.md).

## Verified on 2026-12-01 (final gate)

The final gate covered each checked item below.

- [x] Synthetic IDs in the fictional year 2099: seed CVE-2099-10001 to CVE-2099-10500, browser CVE-2099-12000 to CVE-2099-12047 (`packages/server/src/db/seed-data.ts`, `packages/web/src/data/demo-data.ts`).
- [x] Simulator G1 fix: one meaning per strategy in API and browser modes (`packages/server/src/domain.ts`, `packages/web/src/lib/simulation.ts`).
- [x] Browser sandbox for remediation when the API is not connected (`packages/web/src/lib/sandbox.ts`).
- [x] Hosted static demo build mode, `VITE_STATIC_DEMO=true` (`packages/web/src/lib/api-client.ts`).
- [x] Cemetery tombstones and ornaments, legend, sort control, quick filters, and first-visit card (`packages/web/src/pages/cemetery-page.tsx`). The manual contrast check is still pending under [Manual validation](#manual-validation-pending).
- [x] Readability and theme changes, including readable audit details (`packages/web/src/lib/audit-format.ts`, `packages/web/src/styles/`).
- [x] Property-based tests with fast-check: 15 properties, seed 2026, 300 runs each (`packages/shared/test/properties.test.ts`).
- [x] Closing a task after a failed verification needs new evidence in that request (`packages/server/tests/api.test.ts`).
- [x] Control-based simulator strategies never weaken a stronger existing control (`packages/server/tests/simulation.test.ts`).
- [x] `npm run dev`, `npm run dev:server`, and `npm run seed` build `@zdc/shared` first, so a fresh clone needs only `npm install` and `npm run dev`.
- [x] Secret guard hook and script (`.kiro/hooks/secret-guard-before-publish.json`, `scripts/secret-guard.mjs`). The `--all` scan ran at the final gate (see [Publishing](#publishing)). Hook runs are not logged.
- [x] A recorded review run of the custom agent `evidence-integrity-reviewer` (`.kiro/agents/`): first verdict BLOCK, 10 of 12 findings fixed, results in the [testing report](testing-report.md#evidence-integrity-review).

## Documentation

- [x] Every document R10.4 requires exists: README, architecture, decisions, threat model, data sources, API, installation, user manual, security limitations, testing report, submission draft, storyboard, Kiro evidence, and traceability matrix.
- [x] The testing report lists executed commands with results, and a separate "Not executed" list.
- [x] Known gaps are documented in [security limitations](security-limitations.md) and under "Known gaps" in `.kiro/specs/zero-day-cemetery/tasks.md`.
- [x] Traceability matrix rewritten to the as-built state: 57 criteria, 17 verified, 36 partial, 4 implemented.
- [x] `tasks.md` updated for the 2026-12-01 additions: its "Last verified" line records the final gate, and task 1.5 lists all three hooks.
- [x] Every image the README embeds exists in `docs/screenshots/` and shows synthetic labels (regenerated with CVE-2099 IDs on 2026-12-01).
- [ ] All docs checked against the code after the 2026-12-01 changes.
- [x] An evidence-integrity review of the README, docs, and UI copy, with its verdict recorded. On 2026-12-04 two more runs reviewed that day's changes and their fixes; a re-run on the full 2026-12-01 scope is still pending.
- [x] The reviewer's reference facts use the 2099 ID range (`.kiro/agents/evidence-integrity-reviewer.md`).
- [x] Every `[AUTHOR: …]` placeholder in the submission text, the blog post, and the posted X draft replaced. The unused LinkedIn and Bluesky drafts in `docs/social-posts.md` keep theirs.

## Repository and dependencies

- [x] npm workspaces monorepo (`packages/shared`, `packages/server`, `packages/web`) with a committed `package-lock.json`.
- [x] `@zdc/shared` has one runtime dependency, `zod`.
- [x] `.env`, SQLite database files, and their `-wal` and `-shm` files are ignored; `.env.example` matches `packages/server/src/config.ts`.
- [x] Verified environment recorded: macOS, Node.js v24.21.0, npm 11.19.0.
- [ ] A real lint command. The root `lint` script is a placeholder; type checks run inside `npm run build`.
- [ ] `npm ci` from a clean clone (not re-run this cycle).
- [ ] Runs on Linux and Windows. The root `npm run dev` uses `&` and needs a POSIX shell.
- [ ] Other Node.js versions. The `engines` fields in the root, shared, and server packages require Node >= 22.12.0, but only v24 was exercised.

## Shared domain (`packages/shared`)

- [x] Zod schemas and TypeScript types (`schemas.ts`); CVE validation and duplicate detection (`cve.ts`).
- [x] Official-state precedence in `state.ts`; `KNOWN_EXPLOITED` only from KEV membership or `CONFIRMED` evidence (KEV × evidence truth table).
- [x] Remediation state machine with 8 allowed transitions; all 36 ordered status pairs tested.
- [x] Internal priority from 0 to 100 over seven factors, with normalized nonnegative weights, all-zero weights rejected, and the label `Internal priority — not CVSS or EPSS`.
- [x] Deterministic simulation with the exact label `Hypothetical simulation — not exploitation evidence.`
- [x] Deterministic ghost commentary paired with an operational summary, and a deterministic AI fallback.
- [x] Synthetic generator: 500 records by default, seed 2026, `synthetic-seed` provenance and dataset labels.
- [ ] G2: one set of priority category thresholds. Shared uses 25/50/75; server and web use 35/60/80.
- [ ] G3: the server uses shared types and scoring directly instead of its compatibility layer.
- [ ] The test-only shared generator moved to 2099 IDs like the seed and browser data. It still emits years 2020 to 2026.

## Server and API (`packages/server`)

- [x] Routes as documented in [API](api.md). Every `/api` route handler validates its response with `validateOutput` and its input with `parseInput` (Zod); strict bodies reject unknown fields.
- [x] Error envelope with a correlation ID; no stack traces or secret-like values in error bodies (`api.test.ts`, `security.test.ts`).
- [x] Helmet CSP, an exact CORS allowlist, global and per-route rate limits, and a 1 MiB default body limit.
- [x] Parameterized SQL through better-sqlite3 prepared statements.
- [x] An audit event for every state-changing route; no DELETE routes.
- [x] JSON import rejects `isKev: true` and `CONFIRMED` evidence (`security.test.ts`).
- [x] Minimized JSON and CSV reports with spreadsheet-formula neutralization (`exports.test.ts`, `security.test.ts`).
- [x] Bearer token on every route when `ZDC_API_TOKEN` is set (`security.test.ts`); startup fails on a non-loopback `HOST` without one.
- [x] OpenAPI JSON at `GET /documentation` with paths, tags, and summaries.
- [ ] Request and response body schemas in the OpenAPI output.
- [ ] Versioned schema migrations. The `schema_migrations` table is unused.
- [ ] Malformed JSON answered with 400. Some non-application 4xx errors become 500 `INTERNAL_ERROR`.
- [ ] Same-status remediation edits, such as notes only. They return 409 today.
- [ ] Endpoints for asset updates, asset-vulnerability assignment, and control edits.
- [ ] An authenticated audit actor. Today it comes from the unauthenticated `x-actor` header.
- [ ] Import batches written in one transaction.

## Threat intelligence

- [x] Parsers for NVD, CISA KEV, FIRST EPSS, and OSV, tested with fixtures; malformed payloads rejected (`adapters.test.ts`).
- [x] Of the feed adapters, only CISA KEV sets KEV membership and `CONFIRMED` evidence.
- [x] Bounded fetch: HTTPS only, exact host allowlist, no redirects, timeouts, a streamed size cap, retries with backoff, and per-source spacing.
- [x] SQLite cache with a SHA-256 digest checked on read and a 7-day hard cap.
- [x] Live feeds off by default. With feeds disabled, refresh makes no network call and reports `DISABLED` (`api.test.ts`).
- [x] A failing source shows up in source health instead of failing the API (`api.test.ts`).
- [x] Refresh through `POST /api/intelligence/refresh` and `npm run refresh --workspace @zdc/server`.
- [ ] Live requests to NVD, CISA KEV, FIRST EPSS, or OSV (never run).
- [ ] An overlap lock and arguments for the refresh command.
- [ ] Live refresh tried on a separate real-data database (`DATABASE_PATH`, `NODE_ENV=production`, `SEED_DEMO_DATA=false`).

## AI Gravedigger

- [x] Provider interface with the `deterministic-local` provider, which needs no key or network (`ai-fallback.test.ts`).
- [x] Vulnerability text is treated as data; instructions inside it are not followed (`ai-fallback.test.ts`).
- [x] Attack-automation requests are refused with defensive alternatives (`ai-fallback.test.ts`, `security.test.ts`).
- [x] Answers state missing evidence and cite provenance with a retrieval time.
- [x] Optional OpenAI provider, used only with `AI_PROVIDER=openai`, an `AI_API_KEY`, and a per-request `allowExternal: true`. It receives pseudonymized context, refusals always stay local, and any failure falls back to the local provider.
- [ ] An external AI call (never made).
- [ ] External AI reachable from the UI. The UI never sends `allowExternal`.
- [ ] Providers other than OpenAI.

## Web experience (`packages/web`)

- [x] Eight hash-routed workspaces with working navigation (`App.test.tsx`).
- [x] Landmarks, and a skip link that moves focus to main without leaving the page (`App.test.tsx`, `connected-mode.test.tsx`).
- [x] Graves are buttons with full text labels. Arrow keys, Home, and End move focus, and the evidence dossier traps focus and returns it on close (`App.test.tsx`).
- [x] Each grave and the dossier keep "Official evidence state" and "Fictional presentation" in separately labeled regions.
- [x] A synthetic-data banner and data badges in browser demo and local API modes; synthetic local data no longer carries a "Live source" badge (`connected-mode.test.tsx`).
- [x] CVE search and filters for severity, vendor, product, exploitation status, and publication dates, over the loaded records.
- [x] The simulator shows the exact hypothetical label and a screen-reader table for its chart.
- [x] Patch Necromancer saves transitions through the API with the evidence rules; a failed verification reopens the record.
- [x] Reports with client-side CSV (formula-neutralized) and minimized JSON exports.
- [x] Settings for reduced motion (the OS setting is honored too), ghost commentary, the live-feed preference, and scoring weights.
- [ ] Pagination or virtualization. The UI loads the first 48 records.
- [ ] A list or table alternative to the cemetery grid.
- [ ] Persisted asset assignment and control edits. Both are browser previews only.
- [ ] Touch targets of at least 44 by 44 CSS pixels, verified.
- [ ] Token mode in the UI. The UI never sends `ZDC_API_TOKEN` and falls back to demo data.

## Automated validation

- [x] Final gate on 2026-12-02 (01:06 JST), macOS, Node.js v24.21.0, npm 11.19.0: `npm run build` exited 0, `npm test` passed 242 tests in 26 files with 0 failures (shared 142 in 10 files, server 39 in 6, web 61 in 10), `npm audit` found 0 vulnerabilities, and the secret guard (`node scripts/secret-guard.mjs --all`) reported no findings.
- [x] API and UI smoke run in headless Chromium against the real API on a fresh synthetic seed.
- [x] A regression test for each 2026-12-01 fix. The tests for the earlier fixes each failed when their defect was reintroduced. The two fixes made right before the first 2026-12-01 gate have regression tests in `api.test.ts` and `simulation.test.ts`. The page-scroll fix made on 2026-12-02 has a regression test in `App.test.tsx` that failed before the fix.
- [x] Exhaustive tables for remediation transitions, CVSS and EPSS boundaries, and KEV × evidence.
- [x] The gate re-run with all 2026-12-01 changes, including the property-based tests.
- [x] The testing report updated with the final gate.
- [ ] The Playwright end-to-end suite. A config and two smoke specs exist, and the specs expect the API to be down.
- [ ] Automated accessibility checks with axe.
- [ ] Production security headers and CORS rechecked after the 2026-12-01 fixes. They were checked in an earlier cycle only.

## Manual validation (pending)

- [ ] Keyboard-only walkthrough of all eight workspaces.
- [ ] Screen-reader pass, with product, browser, and version recorded.
- [ ] 200% and 400% zoom and reflow.
- [ ] Contrast for text, focus rings, charts, and state colors.
- [ ] Reduced motion from both the OS setting and the in-app toggle.
- [ ] Humor off keeps the same operational information.
- [ ] Mobile layouts in both orientations.
- [ ] Hosted static demo walkthrough on a mobile browser. The desktop path was run automatically in headless Chromium against the public URL.
- [ ] A rehearsal of the [demo storyboard](demo-storyboard.md) against the published build.

## Security review

- [x] No `dangerouslySetInnerHTML` or `innerHTML` in `packages/web/src`.
- [x] Secrets come from environment variables only, and logs redact authorization, cookie, API key, token, password, and secret fields.
- [x] Threat model and security limitations are documented.
- [ ] An independent security review.
- [ ] A canary-secret search across logs, exports, audit rows, and AI prompts.
- [ ] TLS. The API speaks plain HTTP, so keep it on loopback.
- [ ] Rate limits and body limits reviewed in production mode.

## Publishing

- [x] Public repository: <https://github.com/HY3YH/zero-day-cemetery>.
- [x] MIT `LICENSE` at the root; `.kiro/` is not in `.gitignore` and is committed.
- [x] Static demo on GitHub Pages: <https://hy3yh.github.io/zero-day-cemetery/>. It is browser-only, uses synthetic data only, and is built with `VITE_STATIC_DEMO=true`.
- [x] Secret guard script and its PreToolUse hook are in the repository.
- [x] GitHub detects the MIT license (the repository API reports `MIT`), so it shows in the About section.
- [ ] CI. It is not active because the publishing token lacks the `workflow` scope.
- [x] A secret guard scan (`node scripts/secret-guard.mjs --all`) at the final gate and before each push: no findings.

## Submission (deadline: Friday, December 4, 2026, 2:00 PM Pacific Time)

- [x] Category chosen: Costume Contest.
- [x] Demo video under 3 minutes, public on YouTube, showing the app working, with no music or trademarks: <https://youtu.be/S1yu_G6DmBk> (2:52, captions only, no audio).
- [x] Devpost text pasted from [Hackathon submission](hackathon-submission.md), including the link to the Kiro write-up.
- [x] Working app URL (<https://hy3yh.github.io/zero-day-cemetery/>) entered in the form. The static demo needs no credentials.
- [x] Team: an individual entry.
- [x] Confirmation that the project was built during the submission period (Oct 30 to Dec 4, 2026), given by the author on the Devpost form.
- [x] Bonus: a Social Blitz post starting with #KiroweenHackathon26, with its URL in the form: <https://x.com/engineer_num1/status/2128851667093512401>.
- [x] Bonus: a blog post published on DEV from the [blog post draft](blog-post-draft.md), with its URL in the form: <https://dev.to/hiro3/bury-vulnerabilities-before-they-rise-building-zero-day-cemetery-with-kiro-4gbe>.
- [x] Devpost status: Submitted.

## Sign-off

| Role | Name | Commit | Date (JST) | Decision |
|---|---|---|---|---|
| Engineering | PENDING | PENDING | PENDING | PENDING |
| Security | PENDING | PENDING | PENDING | PENDING |
| Accessibility | PENDING | PENDING | PENDING | PENDING |
| Evidence integrity | PENDING | PENDING | PENDING | PENDING |
| Submission owner | PENDING | PENDING | PENDING | PENDING |

A sign-off applies only to the commit it names.
