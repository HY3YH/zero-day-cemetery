# Zero-Day Cemetery — Requirements

**Spec status:** Approved for implementation from the hackathon brief  
**Product tagline:** “Bury vulnerabilities before they rise.”

## Product boundary

Zero-Day Cemetery is a local-first, defensive vulnerability intelligence and remediation platform. The cemetery, ghosts, and outbreak visuals are presentation metaphors. The product never scans external systems, executes exploits, deploys malware, or infers exploitation from severity alone.

## Terms

- **Official state:** Evidence-based vulnerability lifecycle state: `DORMANT`, `WATCHLIST`, `CRITICAL`, `KNOWN_EXPLOITED`, `REMEDIATION_IN_PROGRESS`, `REMEDIATED`, or `REOPENED`.
- **Presentation state:** Fictional Halloween animation or simulator outcome. It must always be labeled “simulated” or “fictional.”
- **Synthetic record:** Generated demonstration or test data with provenance `synthetic-seed`, never verified intelligence.
- **Internal priority:** A 0–100 explainable score calculated by this product. It is not CVSS or EPSS.

## R1 — Living Cemetery

**User story:** As an analyst, I want vulnerabilities represented as interactive graves so I can understand risk without losing operational detail.

### Acceptance criteria
1. The application shall render every loaded vulnerability as a keyboard-focusable gravestone.
2. A gravestone shall visually encode CVSS severity, EPSS probability, KEV membership, exploitation evidence, local exposure, and remediation status.
3. The application shall expose exact values through text, labels, tooltips, and a detail panel; color shall not be the only signal.
4. Users shall search by CVE ID and filter by severity, vendor, product, publication date, and exploitation status.
5. Selecting a grave shall show affected assets, relationships, provenance, retrieval time, priority breakdown, and remediation details.
6. The cemetery shall support responsive layouts, keyboard navigation, accessible contrast, and `prefers-reduced-motion`.
7. Official states and fictional animations shall appear in separately labeled UI regions.

## R2 — Zombie Outbreak Simulator

**User story:** As a defender, I want safe what-if analysis so I can compare remediation strategies.

### Acceptance criteria
1. The simulator shall operate only on local records and synthetic environments; it shall perform no scanning or exploitation.
2. Inputs shall include patch delay, internet exposure, business criticality, compensating controls, and remediation strategy.
3. A pure deterministic function shall produce identical output for identical input.
4. Results shall show affected systems, simulated business impact, exposure trajectory, estimated remediation time, and at least one alternative defensive outcome.
5. Every simulator result shall be labeled “Hypothetical simulation — not exploitation evidence.”

## R3 — AI Gravedigger

**User story:** As either an analyst or executive, I want grounded explanations and remediation guidance.

### Acceptance criteria
1. The assistant shall explain a CVE, CVSS, EPSS, KEV, impact, prioritization, missing evidence, mitigations, checklists, and executive summaries.
2. An AI provider interface shall support optional external LLMs.
3. A deterministic local provider shall fully work without an API key or network access.
4. Untrusted vulnerability text shall be treated as data, delimited from instructions, and never allowed to alter system behavior.
5. Externally sourced statements shall include source attribution and retrieval timestamps.
6. The assistant shall state uncertainty and missing evidence rather than fabricate data.

## R4 — Threat Intelligence Engine

**User story:** As an analyst, I want normalized intelligence from authoritative sources with provenance.

### Acceptance criteria
1. Source adapters shall exist for NVD, CISA KEV, FIRST EPSS, and OSV where applicable.
2. Adapters shall validate untrusted responses, apply timeouts, rate limiting, retry with bounded exponential backoff, and local caching.
3. Normalized records shall retain source URL/name, source record ID, and retrieval/update timestamps.
4. The system shall work offline with clearly labeled synthetic seed data and cached live data when available.
5. Live feed use shall be opt-in and failure shall not prevent local workflows.
6. The system shall never label a vulnerability known-exploited from CVSS or EPSS alone.
7. Refresh support shall be callable through an API and schedulable through a documented command.

## R5 — Prioritization Engine

**User story:** As a vulnerability manager, I want an explainable ranking that reflects threat evidence and business context.

### Acceptance criteria
1. The engine shall consider KEV/known exploitation, EPSS, CVSS, asset criticality, internet exposure, remediation availability, and compensating controls.
2. Users shall configure nonnegative weights; the server shall normalize them.
3. Output shall include a 0–100 internal priority, category, and contribution for every factor.
4. The UI shall visibly distinguish internal priority from official CVSS and EPSS.
5. Missing values shall contribute predictably and appear in the explanation.

## R6 — Patch Necromancer

**User story:** As a remediation owner, I want an auditable workflow from assignment through verified closure.

### Acceptance criteria
1. Users shall assign vulnerabilities to assets and create tasks with owner, due date, notes, and status.
2. Valid lifecycle transitions shall be enforced by a shared state machine.
3. Verification success shall permit remediation; verification failure shall reopen the vulnerability.
4. Users shall record compensating controls and verification evidence.
5. Every mutation shall append an audit event.
6. Reports shall export as safe JSON and CSV without spreadsheet formula injection.
7. The UI shall compare cemetery state before and after planned or completed remediation.

## R7 — Ghost Comedy Engine

**User story:** As a user, I want tasteful humor that makes routine remediation memorable.

### Acceptance criteria
1. Commentary shall react deterministically to risk, overdue tasks, remediation, and missing evidence.
2. It shall never mock victims, celebrate incidents, or imply unverified exploitation.
3. Users shall disable commentary globally in settings.
4. Critical operational information shall remain available when humor is disabled.

## R8 — Assets, reports, and settings

1. Users shall view assets with criticality, environment, owner, internet exposure, controls, and vulnerability count.
2. Users shall view operational metrics, source freshness, audit history, and remediation outcomes.
3. Settings shall manage scoring weights, reduced motion, humor, and live-feed preference.
4. Settings shall persist locally.

## R9 — Security

1. All external/imported input and API payloads shall be schema-validated with explicit size limits.
2. SQL shall use parameter binding.
3. Secrets shall be read only from environment variables and never returned to clients or logs.
4. The API shall implement rate limiting, safe errors, CORS allowlisting, security headers, and an audit log.
5. File imports, if enabled, shall accept only bounded JSON/CSV content, reject executable types, and store no uploaded binaries.
6. Rendered untrusted text shall use framework escaping; no `dangerouslySetInnerHTML`.
7. Dependency audit and security limitations shall be documented.

## R10 — Quality and operations

1. Core local workflows shall work without paid services.
2. Automated tests shall cover parsing, CVE validation, duplicates, CVSS/EPSS, KEV, scoring, simulation determinism, transitions, AI fallback, API failure/offline mode, navigation, accessibility, and responsive behavior.
3. Test fixtures shall include at least 200 labeled synthetic vulnerability/asset combinations.
4. The repository shall include README, architecture, decisions, threat model, sources, API spec, installation, user manual, limitations, testing report, submission draft, video storyboard, Kiro evidence, and traceability matrix.
5. Production builds shall complete from a clean dependency install.
