# Product Steering — Zero-Day Cemetery

## What we are building
Zero-Day Cemetery is a defensive vulnerability intelligence and risk management
platform. The serious product underneath is a CVE triage, prioritization, and
remediation workflow tool. The Halloween "haunted cemetery" theme is a
presentation layer on top of real security data.

## Non-negotiable product principles
1. **Evidence over theme.** Severity (CVSS) alone is NOT evidence of exploitation.
   Exploitation claims require CISA KEV membership or an explicit evidence flag.
   The spooky visuals must never misrepresent the underlying security facts.
2. **Separate real state from fictional state.** Official threat-intel states
   (DORMANT, WATCHLIST, CRITICAL, KNOWN_EXPLOITED, REMEDIATION_IN_PROGRESS,
   REMEDIATED, REOPENED) are data. "Zombie risings" and "outbreaks" are clearly
   labeled hypothetical/fictional presentation scenarios.
3. **Synthetic data is always labeled.** Any record not retrieved from a real
   feed is marked `provenance: "synthetic-seed"` and surfaced to the user as
   demo data. Never present synthetic data as verified intelligence.
4. **Defensive only.** No real exploitation, malware, scanning, or attack
   automation. Simulations are deterministic what-if models over synthetic
   environments.
5. **Source attribution.** Any response derived from external intelligence
   carries its source and a retrieval timestamp.

## Audiences
- Security analysts: need accurate scores, provenance, prioritization breakdowns.
- Non-technical users: need plain-language explanations and clear visuals.

## Tone of the Ghost Comedy Engine
Playful, never cruel. Never mocks real victims or trivializes real incidents.
Always disableable.
