# Zero-Day Cemetery user manual

Zero-Day Cemetery is a local-first tool for vulnerability triage, prioritization, and remediation tracking. Each vulnerability appears as a gravestone. The Halloween theme is presentation only. The text on each grave is the record.

This manual describes the interface as built. Every record in the demo is synthetic. Setup and configuration are in [Installation](installation.md). Known gaps are collected in [Security limitations](security-limitations.md).

## Who it is for

- **Security analysts** who need exact CVSS, EPSS, KEV, and evidence values, provenance, and a breakdown of every priority score.
- **Remediation owners** who move tasks through verification and record the evidence.
- **Non-technical reviewers** who need plain-language summaries and labels that separate facts from theme.

The tool does not scan, discover assets, run exploits, or detect incidents. The simulator is arithmetic over an invented scenario.

## Run modes

The status line under **DEFENSIVE CONSOLE** in the sidebar and the banner above each page show the active mode. While the first health check runs, the sidebar shows **CHECKING LOCAL API**.

| Mode | How you get it | Sidebar | Banner title |
|---|---|---|---|
| Connected local API | Run `npm run dev`, then open http://localhost:5173 | **LOCAL SYNTHETIC DATA** | Local synthetic demonstration data is active |
| Browser demo mode | The web app runs but cannot reach the API, for example `npm run dev:web` alone | **BROWSER DEMO MODE** | Synthetic demonstration data is active |
| Hosted static demo | Open https://hy3yh.github.io/zero-day-cemetery/ | **STATIC BROWSER DEMO** | Hosted demo: synthetic data only |

**Connected local API.** The banner continues: "The local API is connected with invented, labeled records; external intelligence retrieval remains disabled." On first start the server seeds 500 synthetic vulnerabilities (CVE-2099-10001 to CVE-2099-10500), 50 synthetic assets, and 20 remediation tasks. Remediation changes are saved in the local SQLite database with audit events. The simulator and the AI Gravedigger run on the server. To reset the demo, stop the server, delete `packages/server/data/zero-day-cemetery.sqlite*`, and start it again.

**Browser demo mode.** The banner continues: "The local API could not be reached. Browser fallback records are invented and labeled synthetic; remediation changes stay in this browser tab." The browser generates 48 synthetic records (CVE-2099-12000 to CVE-2099-12047), 8 synthetic assets, and 6 demo tasks (task-001 to task-006). The simulator and the AI Gravedigger use browser fallbacks.

**Hosted static demo.** The banner continues: "This build runs entirely in your browser with invented, labeled records. No server, live feed, or AI provider is contacted." It uses the same data and fallbacks as browser demo mode and makes no API requests.

**Browser sandbox.** In both browser modes, Patch Necromancer shows the notice **Browser sandbox**: "Changes stay in this browser tab and reset on reload. Nothing is saved to a server." Task transitions and new tasks follow the server's rules, including the evidence requirement. After each change, the notice **Sandbox change applied** names the new task status and official state. The cemetery, the metrics, and the Reports audit trail reflect sandbox changes until you reload.

A connected database without synthetic records shows **LOCAL API CONNECTED** and the **Local records** badge while live feeds are off. Live feeds were not run during this project's verification. If you start the API after opening the page, reload the page.

## How to read the screen

Four kinds of information appear side by side. Keep them apart.

| Kind | What it means | Where you see it |
|---|---|---|
| Official state | Data. Derived from KEV membership, exploitation evidence, exposure, and the remediation lifecycle | "Official evidence state" on graves and in the dossier |
| Fictional presentation | Theme text and decoration, such as "Quiet spectral watch" or "Gravedigger at work" (connected mode, Remediation In Progress). Never evidence of compromise | "Fictional presentation" on graves, "Fictional presentation only" in the dossier |
| Synthetic record | Invented demo data with provenance `synthetic-seed` | **Synthetic demo** badge, "Synthetic record" at the foot of each grave, "Provenance & retrieval" |
| Internal priority | A 0–100 product score from seven weighted factors. It is not CVSS and not EPSS | "Priority NN/100" and a band on graves, "Internal priority" in the dossier |

**Data badges.** **Synthetic demo** marks invented records and data from a database that holds them. All three run modes show it for the demo data. **Local records** marks records you imported or entered, and a connected database without synthetic records while live feeds are off. **Cached live** marks feed data served from the local cache. **Live source** marks data whose provenance names one of the four feed adapters (NVD, CISA KEV, FIRST EPSS, OSV). With the demo data the app shows neither **Cached live** nor **Live source**.

**The KEV rule.** Known Exploited requires CISA KEV membership or confirmed, attributed exploitation evidence. CVSS and EPSS never set it, however high they are. In the demo data, KEV flags are synthetic scenario flags, not real CISA KEV membership. The dossier's CISA KEV row reads "Synthetic KEV scenario only" for them, and the Threat Intelligence queue labels them "Synthetic KEV scenario". Generic JSON imports through the API cannot set KEV membership. Only the fixed CISA KEV adapter can.

**Why IDs use the year 2099.** No real CVE ID uses the year 2099. Demo IDs use it so that a demo record cannot match a real CVE record or be read as a claim about one. Publication dates on demo records are separate invented values.

**How to read a grave.** From top to bottom a grave shows "Priority NN/100" with its band; the CVE ID; vendor and product; CVSS with its severity, EPSS probability, and KEV (YES or NO, captioned "synthetic flag", "CISA listed", or "not listed"); "Official evidence state"; Evidence, Exposure, Remediation, and Assets; "Fictional presentation"; and, at the foot, the record source (for demo data "Synthetic record") and "Inspect evidence". The collapsible legend **How to read a grave** on Cemetery Overview pairs each official state with its ornament and meaning:

- Known Exploited: cracked stone, ember glow. Critical: toxic green glow. Watchlist: lantern. Remediation In Progress: gravedigger's shovel.
- Remediated: moss, flowers, soft light. Reopened: disturbed soil, violet mist. Dormant: moss, dimmed stone.
- Priority bands, which set the badge color: Urgent (80 and up), High (60 to under 80), Planned (35 to under 60), Monitor (under 35).

Screen readers skip the ornaments. The legend ends: "Ornaments are fictional presentation. The text on each grave is the record."

## Workspaces

The sidebar lists the workspaces in this order. Each has its own address, such as `#/cemetery`.

### Cemetery Overview

Purpose: the triage queue, drawn as graves with the highest internal priority first.

- Metrics: **Critical severity**, **Known exploited**, **Active remediation**, and **Controlled assets**, counted over the loaded records.
- Notices **Official evidence state** ("CVSS or EPSS alone never means known exploited.") and **Fictional presentation**.
- Ghost commentary: "GHOST COMMENTARY · FICTIONAL · <CVE>" with a fictional line and a plain operational summary. It describes the highest-priority grave that matches the filters, or the grave you opened, whatever the sort order. A small decorative ghost sits beside it.
- A first-visit card, **Three things to try**, suggests opening the top grave, sorting by CVSS score, and failing a verification in Patch Necromancer. **Got it** dismisses it for this browser.
- Filters in **Search the grounds**: **CVE ID** (placeholder "Search by CVE ID…", matches any part of an ID), **Severity**, **Exploitation status** (All evidence, KEV membership, Confirmed evidence, Suspected evidence, No evidence), **Vendor**, **Product**, **Published from**, and **Published to**.
- **Quick filters** are toggles: Known exploited, Reopened, Awaiting verification (status Verifying), Internet-exposed (an affected asset is internet-exposed), and Missing data (CVSS or EPSS missing, or no affected asset). They combine with each other and with the fields.
- **Clear all** resets the search, the fields, and the quick filters. The sort order stays.
- **Sort graves by**: Internal priority (the default), CVSS score, EPSS probability, Newest published. The line above the grid reads "Sorted by … · keyboard navigable". For CVSS and EPSS a note says that sorting changes the order, never an official state.
- The count "<n> of <N> loaded records".

Select a grave to open the **Evidence dossier**. It shows badges; "Official evidence state" beside "Fictional presentation only"; **Record summary** (Published, CVSS, EPSS, EPSS percentile, CISA KEV, Exploitation evidence); **Internal priority** ("Product score, separate from CVSS and EPSS") with the points, evidence text, and normalized weight of each factor; **Affected assets & relationships**; **Remediation**; and **Provenance & retrieval** (source, record ID, "Retrieved … UTC").

Limits: the page loads 48 records and has no paging. In connected mode these are the first 48 of 500, ordered by synthetic KEV flag and then CVSS. Search, filters, sorting, and metrics cover only those 48, so a CVE outside them is not found. There is no list or table view of the graves.

### Threat Intelligence

Purpose: check source health and freshness before a signal drives work.

- **Refresh sources** stays disabled until **Enable live threat feeds** is on in Settings. Until then the notice **Live feeds are disabled** shows. The server must also allow live feeds (`ENABLE_LIVE_FEEDS=true`). If it does not, a refresh makes no network call and the cards stay OFFLINE.
- Metrics: **Source adapters**, **Normalized records**, **Stale or offline**.
- **Severity is not exploitation** states the evidence rule and the steps Collect, Validate, Normalize, Derive.
- **Source health** has one card each for NVD, CISA KEV, FIRST EPSS, and OSV: a status badge, **Visible records**, "Retrieved … UTC" or "Never retrieved", and **Visit authoritative source**. In connected mode with feeds off, every card shows OFFLINE and "Never retrieved". In browser modes the cards show DEMO and a fixed demonstration timestamp; no source was contacted.
- **Known-exploited queue** lists up to six loaded records in Known Exploited, each labeled, for example "Synthetic KEV scenario".
- **Freshness before action**: read the timestamp, follow provenance, preserve uncertainty.

Limits: live refresh was not exercised in this project. Do not enable it on the demo database, because the CISA KEV adapter would merge the real catalog into it. Use a separate database for real data, as described in [Installation](installation.md) and [Data sources](data-sources.md).

### Zombie Outbreak Simulator

Purpose: compare defensive timing in a what-if scenario. Every result carries the label **Hypothetical simulation — not exploitation evidence.** "Affected" means included in the scenario, not compromised.

Inputs: **Patch delay** (1–90 days), **Internet exposure** (0–100%), **Business criticality** (1–5), **Compensating controls** (0–100%), **Systems in scenario** (1–500), and **Remediation strategy**. Press **Run deterministic scenario**.

Each run compares the selected strategy with a baseline of standard patching after the entered delay:

- **Accelerated patch** patches in half the entered delay. Daily exposure matches the baseline until the patch lands.
- **Isolate, then patch** restricts network access first, which cuts daily exposure and strengthens controls, and then patches within a short window. It is the default.
- **Compensating control** keeps the entered delay and adds a stronger control. Remediation time does not change.
- **Risk acceptance** keeps the baseline plan. It shows no reduction, and both chart lines match.

Outputs: an impact tier badge; **Systems in scenario** ("Not compromised systems"); **Estimated remediation** for the selected strategy, with the baseline days beside it; **Exposure reduction** versus the baseline; the **Exposure trajectory** chart (dashed baseline, solid selected strategy) with a screen-reader table of daily values; and **Alternative defensive outcome**, which names the strategy you ran and states its exact parameters in one sentence.

Identical inputs always give identical output. Before the first run the page shows **Illustrative baseline preview**. After you change an input it shows **Inputs changed**. In connected mode the API computes the result. Otherwise the browser runs the same arithmetic and shows **Local fallback result**.

Limits: the scenario is not tied to a CVE; it uses a fixed scenario priority. Any non-zero Internet exposure is modeled as internet-facing, so moving that slider further changes nothing. The model does not predict attacks, compromise, or losses.

### AI Gravedigger

Purpose: a grounded, plain-language reading of one loaded record.

- **Vulnerability record** lists the loaded records and shows severity, priority, official state, and asset count for the selection.
- **Output mode**: Analyst, Executive, Remediation, Evidence.
- **Optional focus** takes up to 1,000 characters and is treated only as a preference.
- **Generate grounded analysis** produces the answer. Before the first answer, the shortcuts **Explain the risk signals**, **Plan remediation**, and **Write an executive brief** set a mode and focus for you.
- The answer shows the data badge, the provider, "Generated … UTC", a title such as "Evidence review · CVE-2099-10131", the text, **Checklist**, **Uncertainty & missing evidence**, and **Grounding sources** with retrieval times.

In connected mode the server's `deterministic-local` provider answers without a key or network access. In browser modes the provider is "Local deterministic fallback" and the notice **Local deterministic provider used** appears.

Limits: Analyst and Evidence send the same request, so the server's answer is the same and only the title differs. The server provider does not vary its text by format either: Remediation returns the same text, and Executive differs only in its closing "Executive summary:" line. It reads your focus only to detect requests for attack automation, which it refuses. The browser fallback uses four fixed templates and only quotes your focus in its summary. The UI never requests an external AI provider. Answers restate record fields and add no new evidence.

### Patch Necromancer

Purpose: move remediation tasks through a checked lifecycle with verification evidence.

- Metrics: **Active work**, **Awaiting verification**, **Verified**, **Reopened**.
- **Create task** opens **Create remediation task** (Vulnerability, Affected asset, Owner, Due date, Notes) with the button **Create open task**.
- **Cemetery state preview** compares now with a projection: "Projection assumes every active task passes verification. It does not change official state."
- **Remediation board** columns: Open, In progress, Verifying, Reopened (status FAILED), Verified, Cancelled. Each card shows the CVE ID as its title, the asset, the owner, the due date, and a short task ID such as "Task …0019" or "task-002".
- The task detail shows Task ID, Due date, Last updated, Official state, and Available transitions. Below are Owner notes, **Compensating control** ("Saved with the next transition"), and, while verifying, **Verification evidence**.

| Status | Buttons |
|---|---|
| Open | **Start work**, **Cancel task** |
| In progress | **Send to verification**, **Cancel task** |
| Verifying | **Verification succeeded**, **Verification failed · reopen** |
| Reopened | **Return to work**, **Cancel task** |
| Verified, Cancelled | None (final) |

Both verification buttons stay disabled until **Verification evidence** has at least 5 characters, and each verification outcome needs its own evidence. In connected mode the API rejects text that repeats the evidence already stored on the task (400, "New verification evidence is required for VERIFIED and FAILED statuses"), so the text of a failed verification cannot close the task. In connected mode each saved change shows **Remediation saved** ("The local API persisted the change and appended an audit event."). **Session audit events** lists the changes made in this session.

Limits: owners, notes, and due dates cannot be edited after creation, and tasks cannot be deleted. The create form lists only the loaded records. A task whose CVE is outside the loaded 48 shows Official state "Unknown". In browser modes the board starts from fixed demo states; a record's official state follows its tasks after you change one of them.

### Asset Inventory

Purpose: review declared assets, their exposure, controls, and vulnerability relationships.

- Notice **No discovery or scanning**: exposure is supplied context, not a scan result.
- Metrics: **Declared assets**, **Internet exposed**, **Critical assets**, **Recorded controls**.
- **Find an asset**: search by **Name, owner, or environment** and filter by **Exposure**.
- The **Systems** table: Asset, Environment, Exposure, Criticality, Controls, Vulnerabilities.
- The detail panel shows **Vulnerability assignments** (the first eight IDs, then "+ N additional assignments") and **Compensating controls**. An ID outside the loaded cemetery records shows "Outside the loaded cemetery page" and "Not loaded".
- **Assign** links a loaded vulnerability. **Record control** takes **Control name**, **Effectiveness**, and **Evidence or detail**.

Limits: **Assign** and **Record control** are browser previews. The notice **Local inventory preview** says "API assignment routes are not yet advertised, so this demo change is not persisted." Leaving the page or reloading discards them, and they never change priority or official state. Assets cannot be created from the UI.

### Reports

Purpose: summarize lifecycle outcomes, source freshness, and the audit trail, and export them.

- Notice **Export safety** and metrics **Tracked records**, **Active remediations**, **Verified outcomes**, **Failed verification**.
- **Cemetery state distribution** counts official states only: "Fictional presentation states are excluded from this report."
- **Remediation outcomes** shows a ring for the verified share, plus Verified, Active, Failed / reopened, and Cancelled.
- **Intelligence freshness** shows the status and retrieval time of each source.
- **Audit trail** has the columns Time, Actor, Action, Entity, Detail, and Mode, with **Search events** and **Entity type**. Details are written for reading, for example "VERIFYING → VERIFIED · official state REMEDIATED · evidence recorded".
- Exports: **CSV audit** and **JSON report** (see walkthrough 5).

Limits: in connected mode the audit trail holds the newest 200 events. Counts cover loaded records and tasks. The JSON report is minimized. The CSV audit keeps the detail column, which holds details such as status changes, official states, and asset names, but no owners, notes, or evidence text. Both exports are built in the browser from loaded data. They do not call the server and add no audit event.

### Settings

Purpose: presentation and scoring preferences.

- **Reduce motion** stops fog drift, pulses, animated charts, and page transitions. The operating system's reduced-motion setting has the same effect.
- **Ghost commentary** turns the fictional commentary on or off. Evidence, states, and scores do not change.
- **Enable live threat feeds** opts in to refresh requests. The server gate still applies; when it is closed, the notice **Live feeds remain blocked** appears.
- **Scoring weights**: one field per factor (exploitation, EPSS, CVSS, asset criticality, exposure, remediation availability, controls), each 0–1000, with defaults 30, 18, 14, 16, 14, 4, and 4. The page shows the **Total raw weight** and each weight's share of 100%. A change recalculates internal priority and re-orders the graves at once.
- **Storage & privacy** names the browser storage key `zdc.settings.v1`. **Restore default settings** returns every setting to its default.

Limits: settings live in this browser. When connected, each change is also sent to the API, but the UI never reads the server copy back. In browser modes the notice **Server settings unchanged** is expected. No setting can relabel severity as exploitation, hide provenance, remove synthetic labels, or enable scanning.

## Walkthroughs

All examples use synthetic records.

### 1. Severity is not exploitation (connected local app)

1. Open **Cemetery Overview** on a freshly seeded database.
2. Type `10131` in **CVE ID** and open CVE-2099-10131. The dossier shows CVSS 10.0 · CRITICAL, EPSS 99.0% (percentile 71.0%), CISA KEV "Not listed in available evidence", and exploitation evidence None. Official evidence state: **Watchlist**. Fictional presentation: "Quiet spectral watch". Internal priority: 48.32/100, with 0.0 points for known exploitation.
3. Press **Escape**, replace the search with `10399`, and open CVE-2099-10399. It shows CVSS 1.7 · LOW, EPSS 71.0%, CISA KEV "Synthetic KEV scenario only", exploitation evidence Confirmed, and the internet-exposed Synthetic asset 049. Official evidence state: **Known Exploited**. Internal priority: 80.56/100.
4. The top severity and probability scores did not make CVE-2099-10131 known exploited. The low-severity record ranks higher because it has exploitation evidence (a synthetic flag) on an internet-exposed asset.
5. Press **Clear all** and set **Sort graves by** to **CVSS score**. CVE-2099-10131 joins the CVSS 10.0 graves at the front, and CVE-2099-10399 drops near the bottom. The note reads "CVSS is severity, not evidence of exploitation. Sorting changes the order, never an official state."
6. Switch back to **Internal priority**. CVE-2099-10399 ("Priority 80.56/100", band Urgent) now ranks above CVE-2099-10131 ("Priority 48.32/100", band Planned).

### 2. Compare what-if strategies

1. Open **Zombie Outbreak Simulator**, keep the default inputs and **Isolate, then patch**, and press **Run deterministic scenario**.
2. Note the impact tier, **Estimated remediation** beside the baseline days, and **Exposure reduction**. The solid line runs well below the dashed baseline and ends early.
3. Choose **Accelerated patch** and run again. The solid line follows the baseline, then drops to zero at half the delay.
4. Choose **Risk acceptance** and run. There is no reduction, and the lines overlap.
5. Run any scenario twice. The results match exactly. Treat them as a planning aid, not as incident data.

### 3. Review evidence with the AI Gravedigger

1. Open **AI Gravedigger**, choose CVE-2099-10131 in **Vulnerability record**, and select **Evidence**.
2. Press **Generate grounded analysis**.
3. In connected mode the provider is `deterministic-local`. Under "Evidence" the answer lists "CVSS: 10 (CRITICAL)", "EPSS: 0.99", "CISA KEV: no evidence recorded", "Official state: WATCHLIST", and internal priority 48.32/100. It states: "Known exploitation is not established by the available record. CVSS and EPSS do not establish exploitation." Five numbered defensive next steps follow and fill **Checklist**.
4. Check **Grounding sources**: the citation is `synthetic-seed` with its retrieval time.
5. Select **Analyst** and generate again. The answer text is the same; only the title changes.

In browser modes the provider is "Local deterministic fallback", and the Evidence template shows "What is known", "What is missing", and "Provenance".

### 4. Reopen, then remediate CVE-2099-10019

In the connected local app these steps change the local database. Reset it afterwards as described under Run modes.

1. Open **Patch Necromancer** and select the card CVE-2099-10019 in **Open** ("Task …0019", owner remediation-team-4@example.invalid). Official state: Remediation In Progress.
2. Press **Start work**, then **Send to verification**.
3. Type `Synthetic regression check failed on staging.` in **Verification evidence** and press **Verification failed · reopen**. The card moves to **Reopened**, and the official state becomes Reopened in the task detail and on the grave.
4. Press **Return to work**, then **Send to verification**.
5. Type `Synthetic package inventory shows the fixed build.` and press **Verification succeeded**. The card moves to **Verified**, and the official state becomes Remediated.
6. Evidence is required. With fewer than 5 characters both verification buttons stay disabled. The API also rejects a verification request without new evidence, including one that repeats the stored failure text (400 VALIDATION_ERROR), and a skipped step such as FAILED → VERIFIED (409 CONFLICT).
7. Open **Reports** and set **Entity type** to Remediation. Each step appears as "Remediation updated" by `local-user`, with the task, CVE-2099-10019, and a detail such as "VERIFYING → FAILED · official state REOPENED · evidence recorded".

The same flow in the hosted demo uses task-002 (CVE-2099-12001), which starts in **Verifying**:

1. Open the hosted demo and go to **Patch Necromancer**. The **Browser sandbox** notice is shown.
2. Select CVE-2099-12001, type evidence of at least 5 characters, and press **Verification failed · reopen**. **Sandbox change applied** reports "task-002 is now Failed. CVE-2099-12001 official state in this tab: Reopened. Nothing was sent to a server."
3. Press **Return to work** and **Send to verification**, type new evidence, and press **Verification succeeded**. The notice now reports Remediated.
4. **Reports** lists the events with actor `browser-sandbox`. Reload the page to start over.

### 5. Export a report

1. Open **Reports**. Narrow the **Audit trail** with **Search events** or **Entity type** if needed. Exports contain only the matching events.
2. Press **CSV audit** to download `zdc-audit.csv` with the columns timestamp, actor, action, entityType, entityId, detail, and dataMode. Every cell is quoted. A cell that starts with =, +, -, or @ gets a leading apostrophe, so spreadsheets do not run it as a formula.
3. Press **JSON report** to download `zdc-report.json`. It holds the loaded records (scores, KEV flag, evidence, official state, internal priority, provenance), the tasks, and the audit events. It omits asset owners, task owners, notes, verification text, and audit detail.
4. Before sharing, check the provenance. Demo exports contain only synthetic data.

### 6. Turn humor and motion off

1. Open **Settings** and switch off **Ghost commentary**. The toast "Settings saved locally" appears, and the footer reads "Humor off".
2. On **Cemetery Overview** the commentary box becomes "OPERATIONAL SUMMARY · <CVE>" with only the plain sentence. In the connected local app on a fresh seed it reads "CVE-2099-10057 holds internal priority 81/100 and official state Known Exploited."
3. Switch on **Reduce motion**. Fog, pulses, chart drawing, page transitions, and decorative animation stop, and the footer reads "Motion reduced".
4. Labels, states, scores, and evidence stay the same.

## Keyboard use

| Keys | Where | Result |
|---|---|---|
| Tab, Shift+Tab | Everywhere | Move between controls. The first stop is **Skip to main content** |
| Enter | **Skip to main content** | Moves focus to the main content without leaving the page |
| Arrow keys | Grave grid | Left and Right move one grave. Up and Down move one row of the grid as displayed |
| Home, End | Grave grid | Jump to the first or last grave |
| Enter, Space | A grave | Opens the **Evidence dossier** with focus on its close button |
| Tab | Open dossier or mobile menu | Focus stays inside until it closes |
| Escape | Open dossier | Closes it and returns focus to the grave |
| Enter, Space | **How to read a grave** | Expands or collapses the legend |
| Escape | Mobile menu | Closes it and returns focus to **Open navigation** |

Choosing a workspace moves focus to its main content. On narrow screens the sidebar is replaced by the **Open navigation** button. It opens the menu as a dialog with **Close navigation**. All other controls are native buttons, links, and form fields.

## Accessibility status

Implemented in code:

- A skip link; landmarks for the sidebar, the "Primary navigation" list, header, main content, and footer; the current workspace is marked in the navigation.
- Graves are buttons whose accessible name includes the CVE ID, severity, official state, and internal priority, for example "CVE-2099-10131, CRITICAL, official state Watchlist, internal priority 48.32". Every value shown by color or decoration is also written as text.
- The dossier and the mobile menu are modal dialogs that keep focus inside and close with Escape.
- Quick filters are toggle buttons that expose their pressed state. The grave legend is a native collapsible element.
- Live regions cover the result count, the mode banners, simulator results, AI answers, and the saved-settings toast.
- The simulator chart has a text title, a description, and a screen-reader table.
- Decoration (fog, ornaments, ambient shapes) is hidden from screen readers. Motion follows **Reduce motion** and the operating system setting.

Automated component tests in a simulated browser (jsdom) check the landmarks, the skip link, the grave buttons and their text, and focus return after the dossier closes.

Not done: no manual keyboard pass, screen-reader test, zoom or reflow check, contrast measurement, or mobile device test has been carried out. Axe scans and the Playwright end-to-end tests were not run. The project makes no WCAG conformance claim. Known gap: the graves have no list or table alternative.

## Glossary

- **CVE**: a Common Vulnerabilities and Exposures identifier, such as CVE-2099-10131. Demo IDs use the fictional year 2099.
- **CVSS**: the Common Vulnerability Scoring System, a 0.0–10.0 severity score with severities such as LOW, MEDIUM, HIGH, and CRITICAL. It measures technical severity, not exploitation.
- **EPSS**: FIRST's Exploit Prediction Scoring System, a probability (shown as a percentage) and a percentile. It is a forecast, not evidence of exploitation.
- **CISA KEV**: the CISA Known Exploited Vulnerabilities catalog. Membership is one of the two ways a record becomes Known Exploited. Demo KEV flags are synthetic.
- **OSV**: the Open Source Vulnerabilities database (osv.dev) of package advisories. It never sets exploitation evidence here.
- **Exploitation evidence**: None, Suspected, or Confirmed. Generic imports can record Suspected with a named source but cannot record Confirmed.
- **Official states**, where the first match wins: Remediated (every active assignment addressed and verified), Reopened (a verification failed), Remediation In Progress (an active task), Known Exploited (KEV membership or confirmed evidence), Critical (HIGH or CRITICAL severity on an internet-exposed asset), Watchlist (suspected evidence or EPSS of at least 10%), and Dormant (none of these). The state Critical is not the same as the CVSS severity CRITICAL.
- **Remediation statuses**: OPEN, IN_PROGRESS, VERIFYING, VERIFIED, FAILED (shown as Reopened), and CANCELLED. Allowed moves: Open to In progress or Cancelled; In progress to Verifying or Cancelled; Verifying to Verified or Failed; Failed to In progress or Cancelled. Verified and Cancelled are final.
- **Internal priority**: a 0–100 product score. Default weights are exploitation 30 (KEV or confirmed counts fully, suspected 0.45), EPSS 18, CVSS 14 (score ÷ 10), asset criticality 16 (highest ÷ 5), exposure 14 (internet 1, limited 0.5, internal 0.15), remediation availability 4 (available 1, none 0.35), and controls 4 (1 minus the strongest control). Weights are normalized to 100. It is never CVSS or EPSS.
- **Fictional presentation**: theme text and ornaments. Never evidence.
- **synthetic-seed**: the provenance kind of invented demo records. Such records show the **Synthetic demo** badge.
- **Browser sandbox**: the in-tab remediation workflow used when the API is not connected. It resets on reload.
