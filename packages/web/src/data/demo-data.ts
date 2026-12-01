import type {
  Asset,
  AuditEvent,
  ExploitationEvidence,
  IntelSource,
  OfficialState,
  PriorityFactor,
  RemediationTask,
  Severity,
  TaskStatus,
  Vulnerability,
} from '../types';

export const DEMO_REFERENCE_TIME = '2026-10-31T20:26:00.000Z';

/** CVSS v3 qualitative severity bands. */
function severityForCvss(score: number): Severity {
  if (score === 0) return 'NONE';
  if (score < 4) return 'LOW';
  if (score < 7) return 'MEDIUM';
  if (score < 9) return 'HIGH';
  return 'CRITICAL';
}

export const demoAssets: Asset[] = [
  {
    id: 'asset-gateway-01',
    name: 'Public API Gateway',
    environment: 'PRODUCTION',
    owner: 'Edge Platform',
    criticality: 5,
    exposure: 'INTERNET',
    controls: [
      { id: 'ctrl-waf', name: 'Managed WAF rules', effectiveness: 0.62, detail: 'Blocks known malicious request patterns.' },
      { id: 'ctrl-rate', name: 'Adaptive rate limits', effectiveness: 0.48, detail: 'Restricts anomalous request bursts.' },
    ],
    vulnerabilityIds: [],
  },
  {
    id: 'asset-payments-02',
    name: 'Payments Worker',
    environment: 'PRODUCTION',
    owner: 'Commerce Reliability',
    criticality: 5,
    exposure: 'LIMITED',
    controls: [{ id: 'ctrl-segment', name: 'Network segmentation', effectiveness: 0.7, detail: 'Worker is isolated from public ingress.' }],
    vulnerabilityIds: [],
  },
  {
    id: 'asset-id-03',
    name: 'Identity Broker',
    environment: 'PRODUCTION',
    owner: 'Identity & Access',
    criticality: 5,
    exposure: 'INTERNET',
    controls: [{ id: 'ctrl-edr', name: 'Endpoint detection', effectiveness: 0.55, detail: 'Behavioral detection and response enabled.' }],
    vulnerabilityIds: [],
  },
  {
    id: 'asset-data-04',
    name: 'Analytics Warehouse',
    environment: 'PRODUCTION',
    owner: 'Data Foundation',
    criticality: 4,
    exposure: 'INTERNAL',
    controls: [{ id: 'ctrl-acl', name: 'Service identity ACL', effectiveness: 0.78, detail: 'Workload access is identity-bound.' }],
    vulnerabilityIds: [],
  },
  {
    id: 'asset-cms-05',
    name: 'Editorial CMS',
    environment: 'PRODUCTION',
    owner: 'Digital Experience',
    criticality: 3,
    exposure: 'INTERNET',
    controls: [{ id: 'ctrl-cdn', name: 'CDN origin shield', effectiveness: 0.44, detail: 'Direct origin access is restricted.' }],
    vulnerabilityIds: [],
  },
  {
    id: 'asset-ci-06',
    name: 'Build Orchestrator',
    environment: 'DEVELOPMENT',
    owner: 'Developer Experience',
    criticality: 4,
    exposure: 'LIMITED',
    controls: [{ id: 'ctrl-ephemeral', name: 'Ephemeral runners', effectiveness: 0.68, detail: 'Workers are destroyed after each build.' }],
    vulnerabilityIds: [],
  },
  {
    id: 'asset-observe-07',
    name: 'Telemetry Collector',
    environment: 'PRODUCTION',
    owner: 'Observability',
    criticality: 3,
    exposure: 'INTERNAL',
    controls: [{ id: 'ctrl-mtls', name: 'Mutual TLS', effectiveness: 0.72, detail: 'All collector connections require workload certificates.' }],
    vulnerabilityIds: [],
  },
  {
    id: 'asset-lab-08',
    name: 'QA Integration Lab',
    environment: 'STAGING',
    owner: 'Quality Engineering',
    criticality: 2,
    exposure: 'LIMITED',
    controls: [{ id: 'ctrl-reset', name: 'Nightly environment reset', effectiveness: 0.5, detail: 'State is rebuilt from controlled images every night.' }],
    vulnerabilityIds: [],
  },
];

interface Blueprint {
  vendor: string;
  product: string;
  summary: string;
  severity: Severity;
  cvss: number | null;
  epss: number | null;
  kev: boolean;
  evidence: ExploitationEvidence;
  state: OfficialState;
  remediation: boolean;
  task: TaskStatus | 'UNASSIGNED';
}

const blueprints: Blueprint[] = [
  { vendor: 'Northstar', product: 'Edge Relay', summary: 'Input boundary flaw in an edge request handler', severity: 'CRITICAL', cvss: 9.8, epss: 0.91, kev: true, evidence: 'CONFIRMED', state: 'KNOWN_EXPLOITED', remediation: true, task: 'IN_PROGRESS' },
  { vendor: 'Lantern', product: 'Identity Bridge', summary: 'Authorization check can be bypassed in a synthetic identity flow', severity: 'CRITICAL', cvss: 9.1, epss: 0.74, kev: false, evidence: 'SUSPECTED', state: 'CRITICAL', remediation: true, task: 'VERIFYING' },
  { vendor: 'Morrow', product: 'Archive Engine', summary: 'Unsafe archive path handling may overwrite local files', severity: 'HIGH', cvss: 8.4, epss: 0.36, kev: false, evidence: 'NONE', state: 'WATCHLIST', remediation: true, task: 'OPEN' },
  { vendor: 'Aster', product: 'Queue Worker', summary: 'Message parser consumes excess memory on malformed input', severity: 'HIGH', cvss: 7.7, epss: 0.18, kev: false, evidence: 'NONE', state: 'REMEDIATION_IN_PROGRESS', remediation: true, task: 'IN_PROGRESS' },
  { vendor: 'Veilworks', product: 'Telemetry Agent', summary: 'Local privilege boundary is incomplete during plugin updates', severity: 'HIGH', cvss: 8.1, epss: 0.08, kev: false, evidence: 'NONE', state: 'DORMANT', remediation: false, task: 'UNASSIGNED' },
  { vendor: 'Northstar', product: 'Edge Relay', summary: 'Header normalization differs between proxy layers', severity: 'MEDIUM', cvss: 6.4, epss: 0.29, kev: false, evidence: 'SUSPECTED', state: 'WATCHLIST', remediation: true, task: 'OPEN' },
  { vendor: 'Lantern', product: 'Token Forge', summary: 'Session metadata remains available after local sign-out', severity: 'MEDIUM', cvss: 5.9, epss: 0.04, kev: false, evidence: 'NONE', state: 'DORMANT', remediation: true, task: 'UNASSIGNED' },
  { vendor: 'Morrow', product: 'Archive Engine', summary: 'Verbose errors reveal internal synthetic path details', severity: 'LOW', cvss: 3.7, epss: 0.01, kev: false, evidence: 'NONE', state: 'REMEDIATED', remediation: true, task: 'VERIFIED' },
  { vendor: 'Aster', product: 'Data Loom', summary: 'Tenant cache entries use an incomplete namespace key', severity: 'HIGH', cvss: 8.0, epss: 0.52, kev: false, evidence: 'SUSPECTED', state: 'REOPENED', remediation: true, task: 'FAILED' },
  { vendor: 'Veilworks', product: 'Build Conductor', summary: 'Artifact metadata validation omits a nested field', severity: 'MEDIUM', cvss: 6.8, epss: null, kev: false, evidence: 'NONE', state: 'DORMANT', remediation: false, task: 'UNASSIGNED' },
  { vendor: 'Cinder', product: 'Content Foundry', summary: 'Preview renderer applies an overly broad content permission', severity: 'HIGH', cvss: 7.5, epss: 0.63, kev: true, evidence: 'CONFIRMED', state: 'KNOWN_EXPLOITED', remediation: true, task: 'OPEN' },
  { vendor: 'Cinder', product: 'Status Beacon', summary: 'Health endpoint exposes synthetic deployment metadata', severity: 'LOW', cvss: 2.9, epss: 0.002, kev: false, evidence: 'NONE', state: 'REMEDIATED', remediation: true, task: 'VERIFIED' },
];

const factorWeights = {
  exploitation: 30,
  epss: 18,
  cvss: 14,
  asset: 16,
  exposure: 14,
  remediation: 4,
  controls: 4,
} as const;

function priorityFor(blueprint: Blueprint, assets: Asset[]) {
  const maxCriticality = Math.max(...assets.map((asset) => asset.criticality));
  const exposures = assets.map((asset) => asset.exposure);
  const exposureValue = exposures.includes('INTERNET') ? 1 : exposures.includes('LIMITED') ? 0.5 : 0.15;
  const bestControl = Math.max(0, ...assets.flatMap((asset) => asset.controls.map((control) => control.effectiveness)));
  const normalized = {
    exploitation: blueprint.kev || blueprint.evidence === 'CONFIRMED' ? 1 : blueprint.evidence === 'SUSPECTED' ? 0.45 : 0,
    epss: blueprint.epss ?? 0,
    cvss: (blueprint.cvss ?? 0) / 10,
    asset: maxCriticality / 5,
    exposure: exposureValue,
    remediation: blueprint.remediation ? 1 : 0.35,
    controls: 1 - bestControl,
  };
  const totalWeight = Object.values(factorWeights).reduce((sum, value) => sum + value, 0);
  const evidence = {
    exploitation: blueprint.kev ? 'Synthetic KEV membership flag' : `${blueprint.evidence.toLowerCase()} exploitation evidence`,
    epss: blueprint.epss === null ? 'EPSS is missing; contribution defaults to zero' : `Synthetic EPSS ${(blueprint.epss * 100).toFixed(1)}%`,
    cvss: blueprint.cvss === null ? 'CVSS is missing; contribution defaults to zero' : `Synthetic CVSS ${blueprint.cvss.toFixed(1)}`,
    asset: `Highest assigned asset criticality ${maxCriticality}/5`,
    exposure: `Highest local exposure is ${exposures.includes('INTERNET') ? 'internet' : exposures.includes('LIMITED') ? 'limited' : 'internal'}`,
    remediation: blueprint.remediation ? 'A remediation path is available' : 'No remediation path recorded',
    controls: `${Math.round(bestControl * 100)}% strongest recorded control effectiveness`,
  };
  const labels = {
    exploitation: 'Known exploitation',
    epss: 'EPSS probability',
    cvss: 'CVSS severity',
    asset: 'Asset criticality',
    exposure: 'Local exposure',
    remediation: 'Remediation availability',
    controls: 'Residual after controls',
  };
  const factors = (Object.keys(factorWeights) as Array<keyof typeof factorWeights>).map((key): PriorityFactor => ({
    key,
    label: labels[key],
    rawValue: key === 'epss' && blueprint.epss === null ? null : normalized[key],
    weight: factorWeights[key],
    contribution: Number(((normalized[key] * factorWeights[key] * 100) / totalWeight).toFixed(1)),
    evidence: evidence[key],
  }));
  const score = Math.round(factors.reduce((sum, factor) => sum + factor.contribution, 0));
  return {
    score,
    category: score >= 80 ? 'IMMEDIATE' as const : score >= 60 ? 'HIGH' as const : score >= 35 ? 'PLANNED' as const : 'MONITOR' as const,
    factors,
  };
}

export const demoVulnerabilities: Vulnerability[] = Array.from({ length: 48 }, (_, index) => {
  const blueprint = blueprints[index % blueprints.length];
  const assetCount = (index % 3) + 1;
  const assets = Array.from({ length: assetCount }, (__, offset) => demoAssets[(index + offset * 3) % demoAssets.length]);
  const year = 2023 + (index % 3);
  const sequence = String(12000 + index).padStart(5, '0');
  // The fictional year 2099 keeps browser demo records from matching, or being mistaken for, real CVE IDs.
  const id = `CVE-2099-${sequence}`;
  const month = String((index % 12) + 1).padStart(2, '0');
  const day = String((index % 27) + 1).padStart(2, '0');
  const revision = Math.floor(index / blueprints.length) + 1;
  // Later revisions shift the scores slightly. Severity, percentile, and the priority breakdown are
  // derived from the shifted values, so every number shown for a record agrees with the others.
  const cvss = blueprint.cvss === null ? null : Math.max(0, Number((blueprint.cvss - (revision - 1) * 0.1).toFixed(1)));
  const epss = blueprint.epss === null ? null : Math.max(0, Number((blueprint.epss - (revision - 1) * 0.008).toFixed(3)));
  const scored: Blueprint = { ...blueprint, cvss, epss, severity: cvss === null ? blueprint.severity : severityForCvss(cvss) };
  return {
    id,
    summary: blueprint.summary,
    description: `${blueprint.summary}. This record is an invented defensive scenario for local demonstration. Revision ${revision} contains no claim about a real product or incident.`,
    vendor: blueprint.vendor,
    product: blueprint.product,
    publishedAt: `${year}-${month}-${day}T12:00:00.000Z`,
    cvss,
    severity: scored.severity,
    epss,
    epssPercentile: epss === null ? null : Math.min(0.999, Number((epss + 0.07).toFixed(3))),
    isKev: blueprint.kev,
    exploitationEvidence: blueprint.evidence,
    officialState: blueprint.state,
    remediationAvailable: blueprint.remediation,
    remediationStatus: blueprint.task,
    remediationGuidance: blueprint.remediation
      ? `Apply the synthetic ${blueprint.product} maintenance release, validate service health, and attach verification evidence.`
      : 'No vendor remediation is present in this synthetic record. Isolate affected assets and review compensating controls.',
    affectedAssets: assets,
    relationships: [
      `${assets[0].name} runs the affected ${blueprint.product} component`,
      assetCount > 1 ? `${assets[1].name} shares a controlled service boundary` : 'No additional synthetic relationship is recorded',
    ],
    provenance: [{
      sourceName: 'Synthetic Scenario Registry',
      sourceRecordId: `synthetic-seed-${String(index + 1).padStart(3, '0')}`,
      retrievedAt: DEMO_REFERENCE_TIME,
      updatedAt: `2026-10-${String((index % 28) + 1).padStart(2, '0')}T08:00:00.000Z`,
      kind: 'synthetic-seed',
    }],
    priority: priorityFor(scored, assets),
    fictionalPresentation: blueprint.state === 'REMEDIATED'
      ? 'Peaceful memorial glow'
      : blueprint.state === 'KNOWN_EXPLOITED'
        ? 'Restless crimson apparition'
        : blueprint.state === 'REOPENED'
          ? 'Reawakened violet mist'
          : 'Quiet drifting cemetery fog',
  };
});

for (const asset of demoAssets) {
  asset.vulnerabilityIds = demoVulnerabilities
    .filter((vulnerability) => vulnerability.affectedAssets.some((assigned) => assigned.id === asset.id))
    .map((vulnerability) => vulnerability.id);
}

export const demoTasks: RemediationTask[] = [
  { id: 'task-001', vulnerabilityId: demoVulnerabilities[0].id, assetId: demoAssets[0].id, owner: 'Mina Patel', dueAt: '2026-11-02', notes: 'Canary maintenance window approved.', status: 'IN_PROGRESS', control: 'WAF rule active while rollout proceeds.', updatedAt: DEMO_REFERENCE_TIME },
  { id: 'task-002', vulnerabilityId: demoVulnerabilities[1].id, assetId: demoAssets[2].id, owner: 'Theo Grant', dueAt: '2026-11-01', notes: 'Validate token rotation after patch.', status: 'VERIFYING', verificationEvidence: 'Synthetic staging test run attached; production validation pending.', updatedAt: DEMO_REFERENCE_TIME },
  { id: 'task-003', vulnerabilityId: demoVulnerabilities[2].id, assetId: demoAssets[3].id, owner: 'Aya Chen', dueAt: '2026-11-06', notes: 'Coordinate archive library upgrade.', status: 'OPEN', updatedAt: DEMO_REFERENCE_TIME },
  { id: 'task-004', vulnerabilityId: demoVulnerabilities[3].id, assetId: demoAssets[1].id, owner: 'Ravi Singh', dueAt: '2026-10-28', notes: 'Drain workers in groups of two.', status: 'IN_PROGRESS', control: 'Malformed-message rejection enabled.', updatedAt: DEMO_REFERENCE_TIME },
  { id: 'task-005', vulnerabilityId: demoVulnerabilities[8].id, assetId: demoAssets[3].id, owner: 'Nora Bell', dueAt: '2026-10-30', notes: 'Prior fix failed tenant-isolation verification.', status: 'FAILED', verificationEvidence: 'Synthetic cross-tenant regression check failed.', updatedAt: DEMO_REFERENCE_TIME },
  { id: 'task-006', vulnerabilityId: demoVulnerabilities[7].id, assetId: demoAssets[6].id, owner: 'Ilan Brooks', dueAt: '2026-10-24', notes: 'Validated on all assigned collectors.', status: 'VERIFIED', verificationEvidence: 'Synthetic package inventory and health-check evidence accepted.', updatedAt: DEMO_REFERENCE_TIME },
];

export const demoIntelSources: IntelSource[] = [
  { id: 'nvd', name: 'NVD', purpose: 'CVE records and CVSS metrics', status: 'DEMO', recordCount: 48, lastRetrievedAt: null, url: 'https://nvd.nist.gov/', dataMode: 'synthetic', note: 'Live adapter unavailable; displaying synthetic records only.' },
  { id: 'cisa-kev', name: 'CISA KEV', purpose: 'Authoritative known-exploited membership', status: 'DEMO', recordCount: 8, lastRetrievedAt: null, url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog', dataMode: 'synthetic', note: 'Membership flags are fictional and do not describe real exploitation.' },
  { id: 'first-epss', name: 'FIRST EPSS', purpose: 'Probability estimates for exploitation activity', status: 'DEMO', recordCount: 44, lastRetrievedAt: null, url: 'https://www.first.org/epss/', dataMode: 'synthetic', note: 'Probabilities are deterministic demonstration values.' },
  { id: 'osv', name: 'OSV', purpose: 'Open-source package advisories', status: 'DEMO', recordCount: 17, lastRetrievedAt: null, url: 'https://osv.dev/', dataMode: 'synthetic', note: 'Package relationships are local examples.' },
];

export const demoAuditEvents: AuditEvent[] = [
  { id: 'audit-001', actor: 'demo.analyst', action: 'VERIFICATION_RECORDED', entityType: 'remediation', entityId: 'task-006', timestamp: '2026-10-31T19:48:00.000Z', detail: 'Synthetic verification accepted; assignment marked addressed.', dataMode: 'synthetic' },
  { id: 'audit-002', actor: 'demo.analyst', action: 'TASK_TRANSITIONED', entityType: 'remediation', entityId: 'task-002', timestamp: '2026-10-31T19:24:00.000Z', detail: 'Moved from IN_PROGRESS to VERIFYING.', dataMode: 'synthetic' },
  { id: 'audit-003', actor: 'local.scheduler', action: 'SOURCE_REFRESH_SKIPPED', entityType: 'intelligence', entityId: 'all', timestamp: '2026-10-31T18:00:00.000Z', detail: 'Live feeds disabled; synthetic seed remains active.', dataMode: 'synthetic' },
  { id: 'audit-004', actor: 'demo.analyst', action: 'CONTROL_RECORDED', entityType: 'asset', entityId: demoAssets[0].id, timestamp: '2026-10-31T17:42:00.000Z', detail: 'Synthetic WAF control effectiveness recorded at 62%.', dataMode: 'synthetic' },
  { id: 'audit-005', actor: 'demo.analyst', action: 'VERIFICATION_FAILED', entityType: 'vulnerability', entityId: demoVulnerabilities[8].id, timestamp: '2026-10-31T16:10:00.000Z', detail: 'Synthetic regression check failed; official lifecycle state reopened.', dataMode: 'synthetic' },
];
