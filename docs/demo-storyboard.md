# Demo video storyboard: Zero-Day Cemetery

Recording script for the Kiroween 2026 demo video. **Total runtime: 2:50.** Judges stop watching at 3:00, so keep the 10-second margin.

Values come from the connected-mode check on a fresh seed (2026-12-01, JST) or from the app's code. Grave positions that were only computed, not seen on screen, are marked "expected"; confirm them in rehearsal. Simulator numbers are left out on purpose: narrate the chart, the remediation days, and the reduction instead. All data in the video is synthetic. Seeded CVE IDs use the fictional year 2099, and seeded KEV flags are synthetic scenario flags, not CISA data.

## Automated recording

The published video follows these segments, with captions instead of narration, and was recorded by [`scripts/record-demo.mjs`](../scripts/record-demo.mjs) instead of by hand. It runs 2:52 at 1080p and 30 fps and has no audio. The script also writes English captions (`.en.srt`) and chapter times into the gitignored `recordings/` folder.

1. Start the API on a fresh database: `cd packages/server && env DATABASE_PATH=/tmp/zdc-video.sqlite PORT=8799 npx tsx src/index.ts`. Delete that database and its `-wal` and `-shm` files before each take, because the remediation walk ends Verified.
2. Start the web app against that API: `cd packages/web && env ZDC_API_PROXY=http://127.0.0.1:8799 npx vite --host 127.0.0.1 --port 5179 --strictPort`.
3. From the repository root, run `node scripts/record-demo.mjs`. It needs ffmpeg with libx264 and a Playwright Chromium (`npx playwright install chromium`).

The script stops with an error instead of finishing the video when an expected element is missing or a checked value is wrong. The second grave by internal priority must be CVE-2099-10399. The simulator result must read 3 days, 97.8, and 21 days. CVE-2099-10131 must be in the AI Gravedigger list, the newest audit row must be the CVE-2099-10019 closure, and the ghost commentary switch must turn off.

## Setup

1. Stop any running server. Delete `packages/server/data/zero-day-cemetery.sqlite*` (the database and its `-wal` and `-shm` files). This also removes earlier tasks and audit events.
2. Do not load `.env` or export feed or AI keys. Live feeds and external AI stay off.
3. Run `npm run dev` from the repository root. The first API start seeds 500 synthetic vulnerabilities and 50 synthetic assets.
4. Open http://localhost:5173 in a clean browser profile: no extensions, no bookmarks bar, no other tabs, DevTools closed.
5. Window 1920×1080, browser zoom 100%. Turn on Do Not Disturb so no notifications appear.
6. Keep any terminal that shows environment variables or tokens off screen. The editor in the closing shot must not show your home directory path in its title bar or breadcrumbs.
7. Load the app once and click "Got it" on the "Three things to try" card so it does not cover the graves during the take.
8. Confirm the starting state: sidebar LOCAL SYNTHETIC DATA, banner "Local synthetic demonstration data is active", toolbar "48 of 48 loaded records".
9. Audio: narration only, or music you have the right to use. No copyrighted music.
10. Prepare the end card: tagline, live demo URL, repository URL.

## Timeline

| # | Time | Segment |
|---|---|---|
| 1 | 0:00–0:10 | Hook |
| 2 | 0:10–0:30 | The cemetery: banner, tombstones, legend, ghost |
| 3 | 0:30–0:52 | CVE-2099-10131: severe, but no exploitation evidence |
| 4 | 0:52–1:22 | "Sort graves by", then CVE-2099-10399 |
| 5 | 1:22–1:44 | Zombie Outbreak Simulator |
| 6 | 1:44–1:58 | AI Gravedigger |
| 7 | 1:58–2:28 | Patch Necromancer: reopen, then remediate |
| 8 | 2:28–2:40 | Reports audit trail and Settings |
| 9 | 2:40–2:50 | Close: Kiro, live demo, tagline |

## Shot list

### 1 · 0:00–0:10 · Hook

- **Action:** start on Cemetery Overview with the graves in view. Move the pointer slowly across the front row.
- **On screen:** "The living cemetery"; sidebar "LOCAL SYNTHETIC DATA"; banner "Local synthetic demonstration data is active".
- **Narration:** "A CVSS 10 looks like an emergency, but severity is not exploitation. Zero-Day Cemetery keeps that line visible, even in a haunted cemetery."
- **Caption:** All data in this video is synthetic · CVE IDs use the fictional year 2099

### 2 · 0:10–0:30 · The cemetery

- **Action:** point at the banner. Hover the top tombstone and its ornament. Open "How to read a grave", show a few rows and the last line, then close it. Point at the ghost commentary.
- **On screen:**
  - Banner: "The local API is connected with invented, labeled records; external intelligence retrieval remains disabled."
  - Metrics: "Critical severity" 25, "Known exploited" 25, "Active remediation" 0, "Controlled assets" 8.
  - Each stone: CVSS, EPSS, KEV ("YES" with "synthetic flag", or "NO" with "not listed"), "Official evidence state", "Fictional presentation", "Synthetic record", and a priority badge ("Priority 81/100" and "Urgent" on the top grave, CVE-2099-10057).
  - Legend: "Ornaments are fictional presentation. The text on each grave is the record."
  - Ghost: "GHOST COMMENTARY · FICTIONAL · CVE-2099-10057", "This grave is rattling its chains near the front of the patch queue, based on the recorded risk factors.", "CVE-2099-10057 holds internal priority 81/100 and official state Known Exploited."
- **Narration:** "Every record here is synthetic, and the banner says so. Each vulnerability is a tombstone. The ornament is decoration. The text on the stone is the record: CVSS, EPSS, KEV, official state, and internal priority. The ghost jokes, but always adds an operational summary."
- **Caption:** Ornaments are decoration · the text on each grave is the record

### 3 · 0:30–0:52 · CVE-2099-10131: severe, but no exploitation evidence

- **Action:** click "Search by CVE ID…" and type `10131`. Click the grave (Enter works too). In the Evidence dossier, point at "Record summary", then "Internal priority", then scroll to "Provenance & retrieval". Press Escape: the dossier closes and focus returns to the grave.
- **On screen:**
  - Toolbar: "1 of 48 loaded records".
  - Dossier header: "Evidence dossier", "CVE-2099-10131", "Borealis Labs · Ledger".
  - "Official evidence state": "Watchlist". "Fictional presentation only": "Quiet spectral watch".
  - Record summary: CVSS "10.0 · CRITICAL", EPSS "99.0% probability", EPSS percentile "71.0%", CISA KEV "Not listed in available evidence", Exploitation evidence "None".
  - "Internal priority", "Product score, separate from CVSS and EPSS", "48.32/100"; the "Known exploitation evidence" row shows "0.0 pts".
  - "Provenance & retrieval": "synthetic-seed" with its retrieval time.
- **Narration:** "CVE-2099-10131: CVSS 10, EPSS 99 percent. No KEV listing, no exploitation evidence. So the official state is Watchlist, not Known Exploited. Internal priority is 48.32, our own product score, with zero points for known exploitation."
- **Caption:** CVSS and EPSS never prove exploitation

### 4 · 0:52–1:22 · "Sort graves by", then CVE-2099-10399

- **Action:** click "Clear all". Set "Sort graves by" to "CVSS score" and pause on the front row. Set it back to "Internal priority". Click CVE-2099-10399 (expected second in this order; if it is not, type `10399` in the search). Point at the Record summary, the affected asset, the official state, and the priority.
- **On screen:**
  - "Sort graves by" with "CVSS score" and "Internal priority"; toolbar "Sorted by CVSS score · keyboard navigable".
  - Sort note under CVSS: "CVSS is severity, not evidence of exploitation. Sorting changes the order, never an official state."
  - Dossier "CVE-2099-10399": CVSS "1.7 · LOW", EPSS "71.0% probability", CISA KEV "Synthetic KEV scenario only", Exploitation evidence "Confirmed".
  - "Official evidence state": "Known Exploited".
  - "Affected assets & relationships": "Synthetic asset 049", "Internet".
  - Internal priority "80.56/100".
- **Narration:** "Sort by CVSS, and the 10.0 graves lead. Sort by internal priority, and exploitation evidence, exposure, and asset criticality weigh in. CVE-2099-10399 has CVSS 1.7, low. Its synthetic KEV flag and confirmed synthetic evidence make it Known Exploited, and an internet-exposed asset lifts its internal priority to 80.56. In this demo, the KEV flag is a scenario flag, not CISA data."
- **Caption:** Low severity can still be urgent when evidence and exposure exist

### 5 · 1:22–1:44 · Zombie Outbreak Simulator

- **Action:** open "Zombie Outbreak Simulator". Leave every input at its default. With "Remediation strategy" set to "Isolate, then patch", click "Run deterministic scenario". Trace the dashed and solid lines, then point at "Estimated remediation" and "Exposure reduction". Switch to "Accelerated patch" and run again.
- **On screen:**
  - Notice "Hypothetical simulation — not exploitation evidence." Keep it in frame.
  - Inputs: "Patch delay", "Internet exposure", "Business criticality", "Compensating controls", "Systems in scenario", "Remediation strategy".
  - Results: "Estimated remediation" with "Baseline: … days" beside it, "Exposure reduction" with "Versus baseline delay", "Not compromised systems".
  - Chart "Exposure trajectory": "Dashed baseline delay" and "Solid defensive strategy".
  - "Alternative defensive outcome": "Isolate, then patch", then "Accelerated patch".
- **Narration:** "The Zombie Outbreak Simulator is a labeled what-if. For Isolate, then patch, compare the solid line with the dashed baseline, the remediation days with the baseline's, and the exposure reduction. Then Accelerated patch. Same inputs, same output. Nothing is scanned or attacked."
- **Caption:** Hypothetical what-if over a synthetic scenario · no scanning

### 6 · 1:44–1:58 · AI Gravedigger

- **Action:** open "AI Gravedigger". In "Vulnerability record", choose "CVE-2099-10131 · Borealis Labs Ledger". Choose the output mode "Evidence". Click "Generate grounded analysis". Scroll slowly to "Grounding sources".
- **On screen:**
  - Header badge "Local provider ready". Answer title "Evidence review · CVE-2099-10131". Provider "deterministic-local", "Generated … UTC".
  - Answer lines: "CISA KEV: no evidence recorded", "Official state: WATCHLIST", "Internal priority: 48.32/100", "Known exploitation is not established by the available record. CVSS and EPSS do not establish exploitation."
  - "Checklist", "Uncertainty & missing evidence", "Grounding sources" with "synthetic-seed" and its retrieval time.
- **Narration:** "The AI Gravedigger uses a deterministic local provider: no API key, no network. It restates the record, says that exploitation is not established, and cites its source with a retrieval time."
- **Caption:** deterministic-local provider · no API key · no network

### 7 · 1:58–2:28 · Patch Necromancer: reopen, then remediate

- **Action:**
  1. Open "Patch Necromancer". In the "Open" column, select the card "CVE-2099-10019" (owner remediation-team-4@example.invalid). It is expected near the bottom of the column; scroll if needed.
  2. Click "Start work", then "Send to verification".
  3. In "Verification evidence", type `Synthetic regression check failed on staging.` and click "Verification failed · reopen". Point at the "Reopened" column and the official state.
  4. Click "Return to work", then "Send to verification".
  5. Type `Synthetic package inventory shows the fixed build.` and click "Verification succeeded".
  6. Open Cemetery Overview, type `10019` in the search, and point at the grave.
- **On screen:**
  - Before: "Bring risk back under control"; detail "Official state": "Remediation In Progress".
  - After the failure: "Reopened" column, "Official state": "Reopened", notice "Remediation saved" / "The local API persisted the change and appended an audit event."
  - After the success: "Verified" column. In the cemetery, the CVE-2099-10019 grave shows "Official evidence state": "Remediated", and the ghost's summary reads "CVE-2099-10019 is marked Remediated. Preserve its verification evidence."
- **Narration:** "Patch Necromancer enforces the remediation lifecycle. Start work, send to verification. Passing or failing needs written evidence. This check failed, so the record is Reopened, not quietly closed. Back to work, verify again, and this time it passes. In the cemetery, the grave now reads Remediated."
- **Caption:** Failed verification reopens the record · closing needs evidence
- **Editing:** you may speed up the typing. Keep every click and every state change on screen.

### 8 · 2:28–2:40 · Reports audit trail and Settings

- **Action:** open "Reports". In "Search events", type `10019` and point at the "Remediation updated" rows of "Audit trail". Open "Settings": switch "Ghost commentary" off and "Reduce motion" on. Open Cemetery Overview (search and sort reset when you leave a page) and point at the summary box and the footer.
- **On screen:**
  - Audit rows "Remediation updated" with "VERIFYING → FAILED · official state REOPENED · evidence recorded" and "VERIFYING → VERIFIED · official state REMEDIATED · evidence recorded"; actor "local-user".
  - Settings toast "Settings saved locally".
  - Cemetery: "OPERATIONAL SUMMARY · CVE-2099-10057"; footer "Humor off · Motion reduced".
- **Narration:** "Every change lands in the audit trail, with the transition and the resulting official state. Humor and motion can be switched off. The evidence stays the same."
- **Caption:** Every state change is audited · humor and motion are optional

### 9 · 2:40–2:50 · Close

- **Action:** cut to the editor with `.kiro/` expanded: `steering/` (product.md, tech.md, structure.md), `specs/zero-day-cemetery/` (requirements.md, design.md, tasks.md), `hooks/` (three hook files), and `agents/` (evidence-integrity-reviewer.md). After 5 seconds, cut to the end card.
- **On screen (end card):** "Zero-Day Cemetery", "Bury vulnerabilities before they rise.", "Live demo: https://hy3yh.github.io/zero-day-cemetery/", "Code: https://github.com/HY3YH/zero-day-cemetery", "All data shown is synthetic."
- **Narration:** "Built with Kiro: steering rules, a spec, hooks, and a custom review agent. Try the live demo. Bury vulnerabilities before they rise."
- **Caption:** none; the end card carries the text.

## Do not say

| Avoid | Say instead |
|---|---|
| "breach", "breached", "compromised" | "modeled exposure", "in the scenario" |
| "infected" | "included in the scenario" |
| "exploited asset", "this server is under attack" | "the record is Known Exploited because of a synthetic KEV flag" |
| "real KEV", "CISA lists this" (for any seeded record) | "synthetic KEV flag" |
| "the AI found…", "the AI discovered…" | "the local provider restates the record" |
| "scans", "detects", "monitors your network" | "tracks records you seed or import" |
| "live data", "real-time threat intel" | "synthetic demo data; live feeds are off" |
| "predicts", "will be exploited" | "a hypothetical what-if" |
| "fully accessible", "WCAG compliant" | nothing: no manual accessibility review was done |
| test counts, "all tests pass" | nothing: leave results to the testing report |

## Rehearsal checklist

- [ ] Fresh database, `npm run dev`, clean profile, 1920×1080, zoom 100%, Do Not Disturb on.
- [ ] Starting state: LOCAL SYNTHETIC DATA, the banner text, "48 of 48 loaded records", metrics 25 / 25 / 0 / 8.
- [ ] Top grave is CVE-2099-10057 at internal priority 81, with the ghost line from segment 2.
- [ ] CVE-2099-10131 shows CVSS 10.0, EPSS 99.0%, Watchlist, 48.32. CVE-2099-10399 shows CVSS 1.7, "Synthetic KEV scenario only", Known Exploited, 80.56.
- [ ] Check where both records land under each sort. Expected from the seed formulas, not yet seen on screen: CVE-2099-10399 second under "Internal priority" and near the end under "CVSS score"; CVE-2099-10131 among the five CVSS 10.0 graves at the front under "CVSS score". Adjust the narration if the screen differs.
- [ ] CVE-2099-10019 starts as Remediation In Progress with one Open task.
- [ ] The simulator shows no "Local fallback result" notice. That notice means the API did not answer.
- [ ] The Gravedigger answer shows the provider "deterministic-local".
- [ ] Every segment fits its slot on a stopwatch, and the total is 2:50 or less.
- [ ] Nothing private on screen: no home directory path, no tokens, no notifications, no unrelated tabs.
- [ ] Record at least two full takes. Between takes, reset the database and click "Restore default settings", because settings are stored in the browser.
- [ ] Hard cuts between segments are fine. Never cut inside a state change.
- [ ] Export at 1080p. Upload to YouTube as Public, confirm the length is under 3:00, and check that the captions spell CVSS, EPSS, and KEV correctly.

## Fallback plan

- **A step fails or shows a different value:** stop the take. Stop the server, delete `packages/server/data/zero-day-cemetery.sqlite*`, run `npm run dev`, and start again from segment 1. The remediation walk cannot be repeated on the same database, because the task ends Verified.
- **Never edit the database by hand,** and never use developer tools to change a state, label, or value.
- **An error notice appears** (for example "Change not saved"): leave it on screen, say what happened, then restart the take. Do not cut around it to fake a success.
- **The sidebar switches to BROWSER DEMO MODE** mid-take: the API stopped. Do not present the rest as connected. Restart.
- **Running long:** shorten segment 4 to the CVE-2099-10399 dossier, then drop the Settings half of segment 8.
- **A local recording is impossible:** record the hosted demo instead. It has different records (CVE-2099-12000 to CVE-2099-12047) and a browser sandbox, so this script's IDs and values do not apply there. Narrate what that screen shows and keep its "Hosted demo: synthetic data only" banner in frame.

## Optional 60-second cut

| Time | Shot | Narration |
|---|---|---|
| 0:00–0:06 | Cemetery with the synthetic banner | "Zero-Day Cemetery: vulnerability triage where severity is never mistaken for exploitation." |
| 0:06–0:20 | CVE-2099-10131 dossier | "CVSS 10, EPSS 99 percent, no KEV listing, no evidence: Watchlist, internal priority 48.32 out of 100." |
| 0:20–0:32 | CVE-2099-10399 dossier | "CVSS 1.7, but a synthetic KEV flag makes it Known Exploited, and an internet-exposed asset lifts its internal priority to 80.56." |
| 0:32–0:40 | Simulator result with its label | "A labeled what-if. Nothing is scanned or attacked." |
| 0:40–0:54 | Failed verification and Reopened, a visible cut, then Verified and the Remediated grave | "Failed verification reopens the record. With evidence, it is remediated." |
| 0:54–1:00 | End card | "Built with Kiro. Bury vulnerabilities before they rise." |
