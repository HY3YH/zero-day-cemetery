# Testing Report

## Report status

**Execution status: PASS (local, offline).** The production build, every automated suite, the dependency audit, and the secret guard passed at the final gate on 2026-12-02 (01:06 JST). After the gate, the demo path was run end to end in headless Chromium against the real API on a fresh seed, and the static browser-only build was checked at its public URL after deployment. Both runs took place at 23:56 JST. The project's custom evidence-integrity reviewer agent reviewed the judge-facing docs and UI copy earlier the same day, and the findings that mattered were fixed before the final gate. Live threat feeds and external AI were disabled on purpose. This report covers the offline, synthetic-data default only.

Only executed checks are reported as PASS. Checks that were not run are listed under [Not executed](#not-executed).

## Evidence metadata

| Field | Value |
|---|---|
| Final gate time | 2026-12-01T16:06:48Z UTC (2026-12-02 01:06 JST) |
| Operating system | macOS (darwin) |
| Node.js | v24.21.0 |
| npm | 11.19.0 |
| Browser for UI runs | Chromium headless shell (Playwright build 1255), 1440×900 |
| Live network used | No (`ENABLE_LIVE_FEEDS=false`) |
| External AI used | No (`AI_PROVIDER=none`) |
| Databases | Throwaway files under `/tmp`, freshly seeded, deleted after use |

## Final gate

| Command | Status | Result |
|---|---|---|
| `npm run build` (shared, then server, then web) | PASS | Exit 0. Shared and server `tsc`; web `tsc --noEmit` and `vite build`. Bundle: JS 465.84 kB (141.48 kB gzip), CSS 121.27 kB (27.31 kB gzip) |
| `npm test` (all workspaces) | PASS | **242 passed, 0 failed, in 26 files**: shared 142 (10 files), server 39 (6 files), web 61 (10 files) |
| `npm audit` | PASS | `found 0 vulnerabilities` |
| `node scripts/secret-guard.mjs --all` | PASS | 158 files scanned, no secrets or local paths found |

An earlier cycle on 2026-12-01 also booted the compiled server (`node dist/index.js`) and checked the production security headers and the CORS allowlist. That check was not repeated after the later fixes, which did not touch the security middleware.

## Demo path in the browser, connected to the real API

Run on 2026-12-01 at 23:56 JST, after the final gate, with `tsx src/index.ts` on a freshly seeded database and the Vite dev server. All values are synthetic. The same run produced the screenshots in `docs/screenshots/`.

| Step | Status | Observed |
|---|---|---|
| Mode labels | PASS | Banner "Local synthetic demonstration data is active"; sidebar LOCAL SYNTHETIC DATA |
| Cemetery | PASS | 48 graves; top grave CVE-2099-10057 (HIGH, synthetic KEV flag, Known Exploited, internal priority 81) |
| Sort graves by | PASS | CVSS score puts CVE-2099-10434 first (CVSS 10, Watchlist, 55.58). CVE-2099-10399 ranks 44th by CVSS and 2nd by internal priority |
| Evidence dossier | PASS | CVE-2099-10131: CVSS 10.0 · CRITICAL, EPSS 99.0% (percentile 71.0%), CISA KEV "Not listed in available evidence", evidence None, official state Watchlist, internal priority 48.32/100 |
| Low severity, high priority | PASS | CVE-2099-10399: LOW, Known Exploited from a synthetic KEV flag, internal priority 80.56 |
| Simulator (API) | PASS | "Isolate, then patch" with default inputs: LOW impact tier, 24 systems, 3 days against a 21-day baseline, 97.8% exposure reduction, labeled "Hypothetical simulation — not exploitation evidence.", no fallback notice |
| AI Gravedigger | PASS | "Evidence review · CVE-2099-10131" from `deterministic-local`, stating "Known exploitation is not established by the available record." |
| Patch Necromancer | PASS | CVE-2099-10019: Start work, Send to verification, "Verification failed · reopen" (official state Reopened; preview "1 failed verification remains reopened until corrected."), Return to work, Send to verification, "Verification succeeded" (Remediated). Every step showed "Remediation saved" |
| Cemetery after remediation | PASS | The CVE-2099-10019 grave shows official state Remediated |
| Audit trail | PASS | "Remediation updated" rows such as "VERIFYING → VERIFIED · official state REMEDIATED · evidence recorded", actor `local-user` |
| Humor and motion off | PASS | "OPERATIONAL SUMMARY · CVE-2099-10057 …"; footer "Humor off · Motion reduced" |

## Static browser-only build

Built after the final gate with `export VITE_STATIC_DEMO=true && npm run build --workspace @zdc/web -- --base=/zero-day-cemetery/`, deployed to the `gh-pages` branch (live at 23:51 JST), and checked at https://hy3yh.github.io/zero-day-cemetery/ at 23:56 JST.

| Check | Status | Observed |
|---|---|---|
| Mode labels | PASS | Sidebar STATIC BROWSER DEMO; banner "Hosted demo: synthetic data only" |
| Records | PASS | 48 browser records; top grave CVE-2099-12000 (Known Exploited from a synthetic KEV flag, 95.62) |
| Browser sandbox | PASS | task-002 failed verification: "task-002 is now Failed. CVE-2099-12001 official state in this tab: Reopened. Nothing was sent to a server." The grave then shows Reopened. The preview reads "2 failed verifications remain reopened until corrected." because the demo data already holds one failed task |
| Simulator | PASS | Same result as the API for the default inputs, with the hypothetical label |
| AI Gravedigger | PASS | Answered by "Local deterministic fallback" |
| Source cards | PASS | All 4 cards read "Never retrieved"; none shows a retrieval time |
| Network | PASS | 0 API requests and 0 cross-origin requests during the whole run |
| Errors | PASS | No page errors or console errors |

## Publication and hosted demo

| Item | Status | Observed |
|---|---|---|
| Public repository | PASS | https://github.com/HY3YH/zero-day-cemetery. First commit `4bec1e2` on `main` on 2026-12-01, followed by fix commits the same day. GitHub reports visibility public, default branch `main`, and license MIT |
| Secret guard before publishing | PASS | `node scripts/secret-guard.mjs --all` ran before each push with no findings |
| Excluded from the push | Noted | `.github/workflows/` stays local: the publishing token lacks GitHub's `workflow` scope |
| Hosted demo | PASS | https://hy3yh.github.io/zero-day-cemetery/ serves the static build from the `gh-pages` branch. GitHub reports the Pages status as built |
| Hosted demo in a browser | PASS | See [Static browser-only build](#static-browser-only-build) |

## Evidence integrity review

On 2026-12-01 the custom Kiro agent `evidence-integrity-reviewer` (`.kiro/agents/evidence-integrity-reviewer.md`, read-only) reviewed 15 judge-facing files: the README, the submission, storyboard, blog, social, user manual, testing report, and Kiro evidence docs, the cemetery, simulator, remediation, and intelligence pages, the app shell, and the ghost and sandbox modules. Its verdict was **BLOCK: 2 blockers, 2 majors, 8 minors**.

| Finding | Severity | Resolution |
|---|---|---|
| F1 Imported and other non-feed records were labeled "Live source"; a feed-less database was labeled "Cached live" | Blocker | Fixed. Only the four feed adapters' provenance counts as live; imports show "Local records". Test: `packages/web/src/lib/provenance-label.test.ts` |
| F2 In browser and hosted-demo modes, source cards showed a retrieval time for sources nothing contacted | Blocker | Fixed. Demo sources show "Never retrieved". Test in the same file |
| F3 The submission text implied CVSS and EPSS made a record "Critical" | Major | Wording fixed. The underlying browser-demo state issue is open as G11 |
| F4 The testing report had no publication entry, and CI status was unclear | Major | Fixed: [Publication and hosted demo](#publication-and-hosted-demo) |
| F5 A README alt text described a banner the image did not show | Minor | Fixed; the overview screenshot with the banner was added |
| F6, F7 Two sentences overstated when or how tests were checked | Minor | Fixed in the blog draft and the Kiro evidence doc |
| F8, F9 Storyboard said "not exploited" and "priority" without "internal" | Minor | Fixed |
| F10 The priority band "High" reuses a CVSS severity word | Minor | Open as G12 |
| F11 The confirmed-evidence label in the known-exploited queue ignored synthetic provenance | Minor | Fixed |
| F12 The simulator preview said it would "validate the current controls" | Minor | Fixed |

The reviewer was not re-run after the fixes, so no PASS verdict is claimed. The two blocker fixes are covered by tests that failed when the old behavior was put back.

## Regression tests added on 2026-12-01

| Test | Defect it guards against | Failed before the fix? |
|---|---|---|
| `packages/server/tests/api.test.ts` › lists each asset with the sorted CVE IDs linked to it | `GET /api/assets` returned no vulnerability IDs, so Asset Inventory showed no relationships with the API running (gap G4) | Written with the fix. The matching web test below was checked by reintroducing the defect |
| `packages/web/src/connected-mode.test.tsx` › replaces browser fallback tasks with persisted API tasks and keeps the synthetic label | Patch Necromancer kept the browser demo tasks after the API answered, so transitions targeted task IDs the server does not have; the board badge said "Live source" for synthetic data | Yes, checked by reintroducing the defect |
| Same file › shows the vulnerability IDs the API links to each asset | Asset Inventory ignored the API response after first showing fallback data | Yes |
| Same file › says a source was never retrieved instead of showing a placeholder time | Sources that never returned data showed an invented "Retrieved" time | Yes |
| Same file › moves focus to the main region without leaving the current page | The skip link changed the URL hash and routed every page back to the cemetery | Yes |
| `packages/web/src/lib/provenance-label.test.ts` (3 tests) | Reviewer findings F1 and F2 | Yes, checked by reintroducing both defects |
| `packages/web/src/data/demo-data.test.ts` › keep severity, percentile, and the priority breakdown consistent with the CVSS and EPSS they show | Later browser demo records showed a shifted CVSS (for example 9.6) while their severity band and priority breakdown still used the original value (9.8) | Yes, checked by reverting the fix |
| Same file › uses the singular when one failed verification is reopened | The remediation preview read "1 failed verification remain reopened" | Yes, checked by reverting the fix |
| `packages/server/tests/api.test.ts` › requires new evidence to close a task after a failed verification | The stored failure text satisfied the evidence check, so a task could move from VERIFYING to VERIFIED without new evidence | Written with the fix; not run against the old code |
| `packages/server/tests/simulation.test.ts` › control-based strategies › never weaken a stronger existing control | The control bonus was capped at 95%, so with a 98% control the "Compensating control" outcome was worse than the baseline. Found by the property-based-testing sub-agent | Written with the fix; not run against the old code |
| `packages/server/tests/simulation.test.ts` and `packages/web/src/lib/simulation-mapping.test.ts` | G1: simulator strategies meant different things in API and browser modes | Written with the fix |

## Property-based tests

`packages/shared/test/properties.test.ts` holds 15 fast-check properties for P1 to P6 (official state never known-exploited without KEV or confirmed evidence, remediation transitions, weight normalization and score bounds, monotonic priority, deterministic labeled simulation, unique synthetic IDs). Every property runs with `{ seed: 2026, numRuns: 300 }`, so each run sees the same inputs. The sub-agent that wrote them also reported injecting 15 bugs one at a time into a temporary copy of the shared package; the properties caught all 15. That copy was deleted, so this result is reported, not reproducible from the repository.

## Automated test inventory

### `@zdc/shared`: 142 tests, 10 files

| File | Focus |
|---|---|
| `cve-and-schemas.test.ts` | CVE identifier validity and normalization, duplicates, CVSS/EPSS bounds, evidence-source rule, timestamps |
| `state-and-remediation.test.ts` | Official-state precedence, KEV classification, CVSS bands, closure rule, evidence conflicts |
| `state-boundaries.test.ts` | Every CVSS cut point, EPSS 0.0999/0.1/0.1001, KEV × evidence truth table |
| `remediation-transition-matrix.test.ts` | All 36 ordered status pairs (8 allowed, 28 denied), terminal states |
| `priority.test.ts` | 0–100 score, factor contributions, weight normalization, missing values |
| `simulation.test.ts` | Determinism, defensive alternative, exposure wording, synthetic local-only environment |
| `synthetic.test.ts`, `synthetic-500.test.ts` | 500 labeled combinations, fixed seed, distributions, referential integrity, no duplicates |
| `ai-and-ghost.test.ts` | Deterministic local AI grounding and citations; ghost commentary determinism, humor-off parity, prompt-injection resistance |
| `properties.test.ts` | The 15 fast-check properties above |

### `@zdc/server`: 39 tests, 6 files

| File | Focus |
|---|---|
| `adapters.test.ts` | NVD, CISA KEV, FIRST EPSS, and OSV parsing; malformed payload rejection; no exploitation inference from NVD or OSV |
| `api.test.ts` | Offline workflow, import and detail round trip, contained live-feed failure, correlated validation errors, asset vulnerability IDs, new evidence for closure |
| `ai-fallback.test.ts` | Deterministic local provider, source text treated as data, attack-automation refusal |
| `exports.test.ts` | CSV formula neutralization, NUL removal, quoting |
| `security.test.ts` | KEV and confirmed-evidence import forgery rejected, unknown fields rejected, report minimization, bearer-token gate, no secret echo |
| `simulation.test.ts` | One model profile per strategy, risk acceptance equals the baseline, determinism, reduction bounds, label on every strategy, control bonus never weakens a control |

### `@zdc/web`: 61 tests, 10 files

| File | Focus |
|---|---|
| `App.test.tsx` | Navigation to all eight workspaces; each newly opened view starts at its top; landmarks, skip link, semantic grave buttons; evidence dialog focus restoration |
| `connected-mode.test.tsx` | API data replacing fallback data, synthetic labels, asset IDs, "Never retrieved", skip link behavior |
| `cemetery-ui.test.tsx` | Sorting, quick filters, synthetic labels on every grave, the legend, the first-visit card, humor off |
| `sandbox.test.tsx` | Browser sandbox transitions and official states, static demo mode with no network calls |
| `data/demo-data.test.ts` | Browser demo records keep CVSS, severity, percentile, and priority breakdown consistent; remediation preview wording |
| `lib/provenance-label.test.ts` | Only feed adapters count as live provenance; demo source cards show no retrieval time |
| `lib/simulation-mapping.test.ts` | Strategy mapping, response mapping, browser model parity with the API |
| `lib/audit-format.test.ts` | Readable audit actions and details; raw values kept in exports |
| `lib/fallback.test.ts` | Deterministic browser simulation and AI fallback; synthetic offline records |
| `lib/ghost.test.ts` | Ghost commentary determinism, operational summary pairing, no unverified-exploitation language |

## Not executed

- The Playwright end-to-end suite. `packages/web/playwright.config.ts` and two smoke specs exist; they expect the API to be down and were not run.
- Automated accessibility checks (axe). The design sub-agents computed color contrast ratios with a script, which is not a substitute.
- Manual keyboard, screen reader, 200%/400% zoom, and mobile device review.
- `npm ci` from a fresh clone, and any run on Windows or Linux.
- Live NVD, CISA KEV, FIRST EPSS, or OSV requests.
- External AI provider requests.
- CI on GitHub. The workflow files in `.github/workflows/` exist only locally and are not in the published repository.
- A second run of the evidence-integrity reviewer after its findings were fixed.

## Known gaps that affect interpretation

- **G2:** priority category thresholds differ (shared 25/50/75; server and web 35/60/80).
- **G3:** the server mostly runs its own compatible priority implementation, so the shared property tests do not cover that path directly.
- **G5:** the web package keeps its own copies of the domain rules for the browser fallback and the sandbox.
- **G11:** the 48 browser records keep fixed official states, so a record with an active demo task shows its evidence state until a sandbox change derives it.
- **G12:** the internal priority band "High" reuses a CVSS severity word.
- The UI loads the first 48 records only; there is no pagination.

Details are in [Security limitations](security-limitations.md) and `.kiro/specs/zero-day-cemetery/tasks.md`.

## Release decision

**Cleared for offline local demonstration, the public static browser demo, and hackathon submission, with the gaps above disclosed.** Not cleared for internet exposure of the API or for real vulnerability data without the steps in [Installation](installation.md).
