# Kiroween 2026 submission: Zero-Day Cemetery

Paste-ready text for the Devpost form, with the checklist and evidence behind it. The project was submitted on 2026-12-04 (JST): <https://devpost.com/software/zero-day-cemetery>. The text describes behavior that exists in the repository. Gaps are listed under [Honest status](#honest-status).

**Deadline:** Friday, December 4, 2026, 2:00 PM Pacific Time.

## Submission metadata

| Field | Value |
|---|---|
| Project | Zero-Day Cemetery |
| Tagline | Bury vulnerabilities before they rise. |
| Repository | https://github.com/HY3YH/zero-day-cemetery |
| Live demo | https://hy3yh.github.io/zero-day-cemetery/ (static, browser-only build, synthetic data only) |
| Demo video | https://youtu.be/S1yu_G6DmBk (Public, 2:52) |
| Team | Individual entry |
| Devpost | https://devpost.com/software/zero-day-cemetery (Submitted) |
| License | MIT (`LICENSE` at the repository root) |
| Category | Costume Contest (submitted). Frankenstein was the alternative. |

## Category recommendation

**Costume Contest (recommended).** This category rewards a haunting interface whose spooky design elements help the app work, and every costume piece here carries meaning. Each tombstone's ornament encodes its official state (cracked stone and embers for Known Exploited, a lantern for Watchlist, a shovel for Remediation In Progress, moss and flowers for Remediated, violet mist for Reopened), and the same state is printed on the stone as text. The collapsible "How to read a grave" legend explains every ornament and ends with "Ornaments are fictional presentation. The text on each grave is the record." Ghost commentary always carries a plain operational summary, and every fictional region is labeled "Fictional presentation", kept apart from the "Official evidence state".

**Frankenstein (alternative).** Pick this to stress the stitched-together stack: a pure TypeScript domain package, a Fastify API over SQLite, adapters for four public feeds (NVD, CISA KEV, FIRST EPSS, OSV), an AI provider interface with a deterministic local provider, and a React UI that also runs alone in the browser. The feeds and the optional OpenAI provider were never run live, so the visible proof for this category is thinner.

The project was submitted in Costume Contest.

## Kiroween 2026 requirement checklist

| Requirement | Status | Evidence or next step |
|---|---|---|
| Public GitHub repository with all source and run instructions | Done | [Repository](https://github.com/HY3YH/zero-day-cemetery); quick start in the [README](../README.md) |
| Open-source license detectable in the repository About section | Done | MIT `LICENSE` at the root. Check that the About sidebar shows the MIT license |
| `/.kiro` directory at the root, not gitignored | Done | `.kiro/steering/`, `.kiro/specs/zero-day-cemetery/`, `.kiro/hooks/`, `.kiro/agents/` |
| URL to a working app | Done: static demo | [Live demo](https://hy3yh.github.io/zero-day-cemetery/) runs in the browser; no credentials needed |
| Write-up on how Kiro was used | Done | [Kiro development evidence](kiro-development-evidence.md); short version in the About text below |
| Demo video under 3 minutes, public on YouTube | Done | [Public on YouTube](https://youtu.be/S1yu_G6DmBk), 2:52, captions only, recorded from the running local app by [`scripts/record-demo.mjs`](../scripts/record-demo.mjs) |
| Devpost form fields | Done | Submitted on 2026-12-04 (JST) with the text below, the video URL, and six gallery images |
| New project built in the submission period (Oct 30 to Dec 4, 2026) | Confirmed by the author on the Devpost form | The earliest project files date from 2026-10-31 (JST) |

Before you press Submit, open the repository and the live demo in a private browser window and confirm that both load.

## Devpost form fields

**Project name:** Zero-Day Cemetery

**Elevator pitch** (Devpost allows 200 characters):

> A haunted cemetery for vulnerability triage. Every CVE is a tombstone, and the text on it keeps severity, probability, and exploitation evidence apart.

**Short description** (300 characters or fewer):

> Zero-Day Cemetery is a local-first vulnerability triage and remediation tracker with a haunted cemetery UI. Each CVE is a tombstone that states CVSS, EPSS, KEV, and an evidence-based official state, so severity never becomes an exploitation claim. All demo data is synthetic and labeled.

**Built with:** TypeScript, React, Vite, Tailwind CSS, Framer Motion, TanStack Query, Node.js, Fastify, SQLite, better-sqlite3, Zod, Vitest, fast-check, Playwright, GitHub Pages, Kiro

**Try it out:**

- Live demo: https://hy3yh.github.io/zero-day-cemetery/
- Source: https://github.com/HY3YH/zero-day-cemetery

**Video:** https://youtu.be/S1yu_G6DmBk

**Image gallery** (files in [`screenshots/`](screenshots/), synthetic data only, CVE-2099 IDs): `cemetery.png`, `cemetery-overview.png`, `evidence-dossier.png`, `simulator.png`, `remediation-reopened.png`, `gravedigger.png`.

## Devpost "About the project" (paste-ready)

Copy everything between the two horizontal rules. Links in this block are absolute so they work on Devpost.

---

### Inspiration

Vulnerability queues mix signals that answer different questions. CVSS rates technical severity. EPSS is a probability. CISA's Known Exploited Vulnerabilities (KEV) catalog lists vulnerabilities with evidence of exploitation. Dashboards often fold all three into one red color, so a CVSS 10 reads like an active attack. We wanted a triage board that keeps the difference visible, and Kiroween gave us a reason to make it memorable.

### What it does

Zero-Day Cemetery is a local-first, defensive tool for vulnerability triage, prioritization, and remediation tracking. Each vulnerability is a tombstone. The theme is presentation only: the text on each stone is the record.

- **Cemetery Overview:** tombstones show CVSS, EPSS, KEV, the official evidence state, and an internal priority (0–100). Decorative ornaments mirror the state and are explained in the "How to read a grave" legend. Sort the graves by internal priority, CVSS score, EPSS probability, or publication date, apply quick filters, and open an Evidence dossier with a per-factor priority breakdown and provenance.
- **One evidence rule everywhere:** Known Exploited needs CISA KEV membership or confirmed, attributed evidence. CVSS and EPSS never set it.
- **Zombie Outbreak Simulator:** a deterministic what-if over a synthetic scenario that compares remediation strategies. Every result says "Hypothetical simulation — not exploitation evidence."
- **AI Gravedigger:** grounded answers from a deterministic local provider (no API key, no network), with citations, retrieval times, stated uncertainty, and defensive next steps. It refuses to help automate exploitation.
- **Patch Necromancer:** a remediation board with enforced transitions. Passing or failing verification needs written evidence, and a failed verification reopens the record. With the local API, every change is saved with an audit event.
- **Threat Intelligence, Asset Inventory, Reports, Settings:** source freshness for NVD, CISA KEV, FIRST EPSS, and OSV; an asset table (nothing is discovered or scanned); a searchable audit trail with CSV and JSON exports; reduce motion, ghost commentary off, and adjustable scoring weights.

Two synthetic records show the rule. CVE-2099-10131 has CVSS 10.0 and EPSS 99%, but no KEV flag and no exploitation evidence, so it stays at Watchlist with internal priority 48.32. CVE-2099-10399 has CVSS 1.7, but its synthetic KEV flag and confirmed synthetic evidence make it Known Exploited, and an internet-exposed asset lifts its internal priority to 80.56.

All demo data is synthetic and labeled. Synthetic CVE IDs use the fictional year 2099, so they cannot match a real CVE record. In the demo, KEV flags are synthetic scenario flags, not real CISA KEV membership.

**Try it in a minute:** open the [live demo](https://hy3yh.github.io/zero-day-cemetery/). It runs entirely in your browser with 48 invented records and contacts no server, feed, or AI provider. Compare CVE-2099-12000 (synthetic KEV flag, Known Exploited) with CVE-2099-12001 (CVSS 9.1, EPSS 74%, no KEV flag or confirmed evidence, so not Known Exploited), run the simulator, then pass or fail a verification in Patch Necromancer. Sandbox changes reset on reload.

### How we built it

- **Monorepo with npm workspaces.** `@zdc/shared` holds the domain as pure TypeScript: Zod schemas, CVE validation, official-state derivation, the remediation state machine, priority scoring, the deterministic simulator, and the synthetic data generator. It does no I/O and depends only on Zod.
- **API:** Fastify 5 with better-sqlite3 and Zod validation on every route. Prepared statements only, Helmet security headers, an exact CORS allowlist, per-route rate limits, error envelopes with correlation IDs, and an audit event for every state change. The API has no delete routes.
- **Web:** React 18, Vite, Tailwind CSS, Framer Motion, and TanStack Query. Graves are real buttons with full text labels and arrow-key navigation, and the dossier is a focus-trapped dialog. Decoration is hidden from screen readers and stops under reduced motion.
- **Threat-intel adapters** for NVD, CISA KEV, FIRST EPSS, and OSV share one bounded fetch: HTTPS host allowlist, timeouts, response size caps, retry with backoff, and a SHA-256-checked SQLite cache. Feeds are off by default, and only the fixed CISA KEV adapter can set KEV membership.
- **AI provider interface:** `deterministic-local` is the default. An optional OpenAI provider needs a key plus a per-request opt-in and receives pseudonymized context.
- **Static demo:** the same web app, built in static mode for GitHub Pages, runs alone in the browser with synthetic records and a remediation sandbox that applies the same transition rules as the server.
- **Tests:** Vitest unit and integration suites, plus fast-check property tests with a fixed seed.

### How we used Kiro

- **Steering** (`.kiro/steering/`): `product.md` holds the non-negotiable evidence rules, `tech.md` the stack, testing, and security defaults, and `structure.md` the layout and naming. They are always-included steering files, so every session starts from the same rules.
- **Spec-driven development** (`.kiro/specs/zero-day-cemetery/`): `requirements.md` (R1–R10, 57 acceptance criteria), `design.md`, and `tasks.md` (8 phases, statuses, known gaps). `tasks.md` doubles as a handoff ledger: the 2026-12-01 session resumed from its prioritized handoff list.
- **Hooks** (`.kiro/hooks/`): an evidence-integrity prompt at session start, a configured `npm test` run after each spec task, and a secret guard that blocks `git commit`, `git push`, and `gh repo create` when publishable files contain credentials, private keys, a tracked `.env` file, or absolute home-directory paths.
- **Custom agent:** `evidence-integrity-reviewer`, created with Kiro's custom-agent-creator. It is read-only and returns file:line findings with a PASS, PASS WITH FIXES, or BLOCK verdict.
- **Sub-agents:** context-gatherer sub-agents inventoried the as-built web app and server and found connected-mode defects. Parallel sub-agents then rewrote the docs from a verified fact sheet.
- **Property-based tests:** 15 fast-check properties pin the shared domain rules with a fixed seed. For example, no mix of CVSS, EPSS, exposure, or task history can produce Known Exploited without KEV membership or confirmed evidence. The sub-agent that added them also found a simulator bug the existing tests had missed: two strategies capped a compensating control at 0.95, which weakened a stronger existing control. It is fixed, with a regression test.
- **A demo video recorded by Kiro:** a Kiro session wrote [`scripts/record-demo.mjs`](https://github.com/HY3YH/zero-day-cemetery/blob/main/scripts/record-demo.mjs). It drives the running app in headless Chromium, captures frames through the Chrome DevTools screencast, and encodes them with ffmpeg. It checks on-screen values, such as the simulator result and the newest audit row, and stops the take if one is wrong. The first take exposed a bug: a newly opened view kept the previous view's scroll position. The fix came with a regression test that failed before it.
- **Kiro IDE:** the work ran in Kiro IDE agent sessions. We did not use MCP servers or Kiro powers.

Full write-up: https://github.com/HY3YH/zero-day-cemetery/blob/main/docs/kiro-development-evidence.md

### Challenges we ran into

- **Theme versus evidence.** A cracked, glowing grave can look like proof of an attack. We kept ornaments decorative and hidden from screen readers, printed the official state as text on every stone, labeled every fictional region, paired every ghost line with an operational summary, and labeled every simulator result.
- **Contract drift between layers.** The web app, server, and shared package grew their own names and thresholds. We found and documented three gaps: G1 (simulator strategies meant different things in API and browser modes), G2 (priority category thresholds of 25/50/75 in shared versus 35/60/80 in server and web), and G3 (a server compatibility layer that erases shared types). G1 is fixed. G2 and G3 are open and documented.
- **Connected-mode bugs.** Kiro sub-agents that inventoried the code found defects the existing tests missed. Patch Necromancer and Asset Inventory kept their browser demo data after the API answered, so remediation transitions targeted task IDs that did not exist on the server. Synthetic data carried a "Live source" badge, never-retrieved sources showed a placeholder time, and the skip link routed back to the cemetery. Each fix came with a regression test that failed before the fix.
- **Synthetic IDs that looked real.** Seeded IDs with real years could match real CVE records and be misread as claims about them, so every synthetic ID moved to the fictional year 2099.
- **Dependency hygiene.** Upgrades to Fastify 5, Zod 4, Vite 8, Vitest 5, and better-sqlite3 13 brought `npm audit` to 0 findings. Swagger UI was removed because it pulled in a vulnerable dependency.

### Accomplishments that we're proud of

- The evidence rule is enforced in the shared state derivation, the import route (which rejects KEV and confirmed-evidence flags), the AI provider's answers, and the UI labels.
- The app works offline with no API keys, accounts, or paid services, and the hosted demo contacts no server, feed, or AI provider.
- Remediation is a real lifecycle: failed verification reopens the record, closure needs evidence, and every step lands in the audit trail.
- The demo path was checked end to end in headless Chromium against the real API on a fresh seed.
- Humor and motion can be switched off without losing any state, score, or label.

### What we learned

- Separate fields are not enough. Severity, probability, and evidence need separate words on screen, or the theme blurs them.
- A shared domain package prevents drift only when every layer uses it directly. G1 to G3 appeared where layers kept their own copies.
- A regression test that fails before the fix is the quickest proof that a bug is understood.
- A written handoff list in `tasks.md` let a new session start exactly where the last one stopped.

### What's next for Zero-Day Cemetery

- Close G2 (one set of priority categories) and G3 (the server uses shared types and scoring directly).
- Pagination and server-side search beyond the first 48 records, plus a list view of the cemetery.
- API endpoints for asset assignment and control edits, which are browser-only previews today.
- Schema migrations for the SQLite database.
- Run the Playwright smoke tests and axe, then a manual keyboard, screen-reader, zoom, contrast, and mobile review.
- Live threat feeds against a separate database, never the synthetic demo database.

---

**Optional personal additions.** The block above reads complete as is. To add your own voice, write a sentence under Inspiration (why you built this), How we used Kiro (what changed in your workflow), Accomplishments (what you are proud of), or What we learned (a personal lesson about building with Kiro).

## Judging criteria map

| Criterion | Where to look |
|---|---|
| Potential Impact | The problem is everyday triage confusion: severity read as exploitation. The tool runs locally with no paid service or key ([Installation](installation.md)). Analysts get exact scores, provenance, and factor breakdowns; non-technical owners get plain labels and operational summaries ([User manual](user-manual.md)). Remediation is tracked through verification, and the defensive boundary rules out scanning and exploit execution. |
| Technological Implementation | Pure domain rules in `packages/shared/src/` (`state.ts`, `remediation.ts`, `priority.ts`, `simulation.ts`); Zod on every route and prepared statements in `packages/server/src/`; bounded fetch in `packages/server/src/adapters/bounded-fetch.ts`; AI provider interface in `packages/server/src/ai/`; property tests in `packages/shared/test/properties.test.ts`. See the [Testing report](testing-report.md) and [Threat model](threat-model.md). |
| Design | Tombstones, state ornaments, and the legend in `packages/web/src/components/haunted-art.tsx` and `packages/web/src/styles/cemetery.css`; keyboard-navigable graves and a focus-trapped dossier; reduce motion and humor off in Settings; [screenshots](screenshots/). |
| Innovation / Idea | A Halloween metaphor bound by evidence rules: "Synthetic KEV scenario only" on seeded records, fictional-year CVE IDs, a simulator that labels itself hypothetical, and an AI answer that says when exploitation is not established. The rules live in [`.kiro/steering/product.md`](../.kiro/steering/product.md). |
| Presentation | A 2:52 captions-only video recorded from the running app by [`scripts/record-demo.mjs`](../scripts/record-demo.mjs), the [demo storyboard](demo-storyboard.md), the live static demo, the [README](../README.md) with screenshots, and the status table below. |

## Optional bonus prizes

| Prize | What to do | Material |
|---|---|---|
| Social Blitz | Post about the project with #KiroweenHackathon26 and add the post link to the form | Entered. Post: https://x.com/engineer_num1/status/2128851667093512401 ([drafts](social-posts.md)) |
| Bonus Blog | Publish the blog post and add its URL to the form | Entered. Post on DEV: https://dev.to/hiro3/bury-vulnerabilities-before-they-rise-building-zero-day-cemetery-with-kiro-4gbe ([source](blog-post-draft.md)) |
| Best Demo | Nothing to enter; it is judged automatically from the video | [Demo storyboard](demo-storyboard.md) |

Best Startup, Best Student, Best Ghost of Kiroween Past, and Best Kiro Crew App have their own eligibility rules. The submission does not enter them.

## Honest status

| Area | Status |
|---|---|
| Local app (API and web) | Working. The demo path was verified in headless Chromium against the real API on a fresh seed on 2026-12-01 (JST), and again by `scripts/record-demo.mjs` on 2026-12-04 (JST). |
| Hosted static demo | Browser-only build with 48 synthetic records. It contacts no server, feed, or AI provider. Remediation runs in a sandbox that resets on reload. |
| Build, tests, audit | At the final gate on 2026-12-02 (01:06 JST), on macOS with Node.js v24.21.0 and npm 11.19.0: `npm run build` succeeded, `npm test` passed 242 tests in 26 files with 0 failures (shared 142 in 10 files, server 39 in 6, web 61 in 10), `npm audit` found 0 vulnerabilities, and the secret guard (`node scripts/secret-guard.mjs --all`) reported no findings. Details: [Testing report](testing-report.md). |
| Property-based tests | fast-check with fixed seed 2026 and 300 runs per property, part of the shared suite that `npm test` runs. |
| Live threat feeds | Implemented and off by default. Never run against the real services; the parsers are tested with fixture payloads. |
| External AI | OpenAI provider implemented, never called, and not reachable from the UI, which never sends the opt-in. Anthropic is not implemented. |
| Accessibility | Landmarks, a skip link, keyboard-navigable graves, a focus-trapped dialog, and reduced motion are built in. The Playwright smoke specs and axe were not run, and no manual keyboard, screen-reader, zoom, contrast, or mobile review was done. |
| Simulator strategy mapping (G1) | Fixed on 2026-12-01: each strategy has one meaning in API and browser modes. |
| Priority categories (G2), server compatibility layer (G3) | Open and documented. |
| Scale | The UI loads the first 48 records. There is no pagination, CVE search covers loaded records only, and the cemetery has no list view. |
| Asset assignment and control edits | Browser-session previews only. The API has no endpoints for them. |
| Other known gaps | No schema migrations. A same-status remediation edit returns 409. Some malformed requests return 500 instead of 400. See [Security limitations](security-limitations.md). |
| Platform | Verified on macOS only. Windows was not tested. |
| CI | No CI runs on GitHub. Every result above comes from local runs. |

## Links for judges

- [README](../README.md): overview, quick start, evidence rules
- [Installation and operations](installation.md)
- [User manual](user-manual.md)
- [Architecture](architecture.md) and [architecture decisions](decisions.md)
- [API](api.md)
- [Data sources](data-sources.md)
- [Threat model](threat-model.md) and [Security limitations](security-limitations.md)
- [Testing report](testing-report.md) and [Traceability matrix](traceability-matrix.md)
- [Kiro development evidence](kiro-development-evidence.md)
- [Demo storyboard](demo-storyboard.md)
- [`.kiro/`](../.kiro/): steering, spec, hooks, and the custom agent
