import { demoAssets, demoIntelSources, DEMO_REFERENCE_TIME } from '../data/demo-data';
import { deterministicAiAnalysis, type AiMode } from './local-ai';
import {
  applySandboxTransition,
  createSandboxTask,
  sandboxAuditTrail,
  sandboxChangeNotice,
  sandboxTasks,
  sandboxVulnerabilities,
  type SandboxOutcome,
} from './sandbox';
import { deterministicSimulation } from './simulation';
import type {
  AiCitation,
  AiResult,
  ApiResult,
  AppSettings,
  Asset,
  AuditEvent,
  Control,
  DataMode,
  IntelSource,
  PriorityFactor,
  PriorityResult,
  RemediationTask,
  Severity,
  SimulationInput,
  SimulationResult,
  SimulationStrategy,
  TaskStatus,
  Vulnerability,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const RESPONSE_LIMIT = 2 * 1024 * 1024;
const TIMEOUT_MS = 2_000;
const CVE_PATTERN = /^CVE-(?:19|20)\d{2}-\d{4,}$/u;

/**
 * True for the hosted, browser-only build (VITE_STATIC_DEMO=true): the client then makes no
 * network request and serves the labeled synthetic browser data. Read at call time so tests can
 * stub it.
 */
export function isStaticDemo(): boolean {
  return import.meta.env.VITE_STATIC_DEMO === 'true';
}

const FALLBACK_NOTICE = 'The local API is unavailable. Clearly labeled synthetic demonstration data is active.';
export const STATIC_DEMO_NOTICE = 'Hosted static demo: clearly labeled synthetic browser data is active. No server is contacted.';

export class ApiBoundaryError extends Error {
  public constructor(
    message: string,
    public readonly kind: 'network' | 'timeout' | 'http' | 'schema',
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiBoundaryError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ApiBoundaryError(`${label} was not an object`, 'schema');
  return value;
}

function array(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new ApiBoundaryError(`${label} was not an array`, 'schema');
  return value;
}

function text(value: unknown, label: string, fallback?: string): string {
  if (typeof value === 'string' && value.length > 0) return value;
  if (fallback !== undefined) return fallback;
  throw new ApiBoundaryError(`${label} was not a non-empty string`, 'schema');
}

function finite(value: unknown, label: string, fallback?: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (fallback !== undefined) return fallback;
  throw new ApiBoundaryError(`${label} was not finite`, 'schema');
}

function nullableFinite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function boolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function isoTimestamp(value: unknown, fallback = DEMO_REFERENCE_TIME): string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : fallback;
}

function safeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

function enumValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value as T : fallback;
}

function mapControl(value: unknown, index: number): Control {
  const item = record(value, 'control');
  return {
    id: typeof item.id === 'string' ? item.id : `control-${index + 1}`,
    name: text(item.name, 'control.name', 'Recorded control'),
    effectiveness: Math.min(1, Math.max(0, finite(item.effectiveness, 'control.effectiveness', 0))),
    detail: typeof item.notes === 'string' ? item.notes : typeof item.detail === 'string' ? item.detail : 'No additional detail recorded.',
  };
}

function mapAsset(value: unknown, vulnerabilityIds: string[] = []): Asset {
  const item = record(value, 'asset');
  const environment = text(item.environment, 'asset.environment', 'DEVELOPMENT').toUpperCase();
  return {
    id: text(item.id, 'asset.id'),
    name: text(item.name, 'asset.name'),
    environment: enumValue(environment, ['PRODUCTION', 'STAGING', 'DEVELOPMENT'] as const, 'DEVELOPMENT'),
    owner: text(item.owner, 'asset.owner', 'Unassigned team'),
    criticality: Math.min(5, Math.max(1, Math.round(finite(item.criticality, 'asset.criticality', 1)))) as Asset['criticality'],
    exposure: enumValue(item.exposure, ['INTERNAL', 'LIMITED', 'INTERNET'] as const, 'INTERNAL'),
    controls: Array.isArray(item.controls) ? item.controls.map(mapControl) : [],
    vulnerabilityIds,
  };
}

function inventoryVulnerabilityIds(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.vulnerabilityIds)) return [];
  return value.vulnerabilityIds
    .filter((id): id is string => typeof id === 'string')
    .map((id) => id.toUpperCase())
    .filter((id) => CVE_PATTERN.test(id));
}

// Provenance names written by the fixed feed adapters in packages/server/src/adapters/.
const FEED_SOURCE_NAMES = new Set(['NVD', 'CISA KEV', 'FIRST EPSS', 'OSV']);

/**
 * Only the fixed feed adapters produce "live" provenance. Imports and other local records keep a
 * local label, so the UI never claims a live retrieval that the provenance does not show.
 */
export function provenanceKind(sourceName: string, syntheticFlag: boolean): Vulnerability['provenance'][number]['kind'] {
  if (syntheticFlag || sourceName.toLowerCase().includes('synthetic')) return 'synthetic-seed';
  return FEED_SOURCE_NAMES.has(sourceName.trim()) ? 'live' : 'local-import';
}

function mapProvenance(value: unknown): Vulnerability['provenance'][number] {
  const item = record(value, 'provenance');
  const sourceName = text(item.sourceName, 'provenance.sourceName');
  const retrievedAt = isoTimestamp(item.retrievedAt);
  return {
    sourceName,
    sourceRecordId: text(item.sourceRecordId, 'provenance.sourceRecordId'),
    ...(safeHttpsUrl(item.sourceUrl) ? { sourceUrl: safeHttpsUrl(item.sourceUrl) } : {}),
    retrievedAt,
    updatedAt: isoTimestamp(item.updatedAt, retrievedAt),
    kind: provenanceKind(sourceName, item.synthetic === true),
  };
}

const FACTOR_KEYS: Record<string, PriorityFactor['key']> = {
  exploitation: 'exploitation',
  epss: 'epss',
  cvss: 'cvss',
  assetCriticality: 'asset',
  exposure: 'exposure',
  remediationAvailability: 'remediation',
  controls: 'controls',
};

function mapPriority(value: unknown): PriorityResult {
  const item = record(value, 'priority');
  const rawFactors = Array.isArray(item.contributions) ? item.contributions : Array.isArray(item.factors) ? item.factors : [];
  const factors = rawFactors.map((factorValue, index): PriorityFactor => {
    const factor = record(factorValue, `priority factor ${index + 1}`);
    const serverKey = text(factor.factor ?? factor.key, 'priority.factor');
    const key = FACTOR_KEYS[serverKey];
    if (!key) throw new ApiBoundaryError(`Unknown priority factor ${serverKey}`, 'schema');
    const rawWeight = finite(factor.weight, 'priority.weight', 0);
    return {
      key,
      label: text(factor.label, 'priority.label', serverKey),
      rawValue: typeof factor.rawValue === 'number' ? factor.rawValue : null,
      weight: Number((rawWeight <= 1 ? rawWeight * 100 : rawWeight).toFixed(2)),
      contribution: finite(factor.weightedContribution ?? factor.contribution, 'priority.contribution', 0),
      evidence: text(factor.evidence, 'priority.evidence', 'No supporting evidence recorded.'),
    };
  });
  const serverCategory = text(item.category, 'priority.category', 'LOW');
  return {
    score: Math.min(100, Math.max(0, finite(item.score, 'priority.score'))),
    category: serverCategory === 'URGENT' || serverCategory === 'CRITICAL'
      ? 'IMMEDIATE'
      : serverCategory === 'HIGH'
        ? 'HIGH'
        : serverCategory === 'MODERATE'
          ? 'PLANNED'
          : 'MONITOR',
    factors,
  };
}

function mapTask(value: unknown): RemediationTask {
  const item = record(value, 'remediation');
  const controls = Array.isArray(item.controls) ? item.controls : [];
  const firstControl = controls[0];
  return {
    id: text(item.id, 'remediation.id'),
    vulnerabilityId: text(item.vulnerabilityId, 'remediation.vulnerabilityId'),
    assetId: typeof item.assetId === 'string' ? item.assetId : '',
    owner: text(item.owner, 'remediation.owner', 'Unassigned team'),
    dueAt: isoTimestamp(item.dueDate ?? item.dueAt),
    notes: typeof item.notes === 'string' ? item.notes : '',
    status: enumValue(item.status, ['OPEN', 'IN_PROGRESS', 'VERIFYING', 'VERIFIED', 'FAILED', 'CANCELLED'] as const, 'OPEN'),
    ...(isRecord(firstControl) && typeof firstControl.name === 'string' ? { control: firstControl.name } : {}),
    ...(typeof item.verificationEvidence === 'string' ? { verificationEvidence: item.verificationEvidence } : {}),
    updatedAt: isoTimestamp(item.updatedAt),
  };
}

function remediationStatus(tasks: RemediationTask[]): Vulnerability['remediationStatus'] {
  const order: TaskStatus[] = ['FAILED', 'VERIFYING', 'IN_PROGRESS', 'OPEN', 'VERIFIED', 'CANCELLED'];
  return order.find((status) => tasks.some((task) => task.status === status)) ?? 'UNASSIGNED';
}

function fictionalPresentation(state: Vulnerability['officialState']): string {
  if (state === 'REMEDIATED') return 'Peaceful sealed grave';
  if (state === 'REOPENED') return 'Fictional grave reawakening';
  if (state === 'KNOWN_EXPLOITED') return 'Fictional restless grave';
  if (state === 'REMEDIATION_IN_PROGRESS') return 'Gravedigger at work';
  if (state === 'CRITICAL') return 'Toxic glow intensifying';
  if (state === 'WATCHLIST') return 'Quiet spectral watch';
  return 'Dormant moonlit stone';
}

export function mapVulnerabilityDetail(value: unknown): Vulnerability {
  const detail = record(value, 'vulnerability detail');
  const item = record(detail.vulnerability ?? detail, 'vulnerability');
  const id = text(item.id, 'vulnerability.id').toUpperCase();
  if (!CVE_PATTERN.test(id)) throw new ApiBoundaryError('Invalid CVE identifier from API', 'schema');
  const assignments = Array.isArray(detail.affectedAssets) ? detail.affectedAssets : [];
  const affectedAssets = assignments.map((assignmentValue) => {
    const assignment = record(assignmentValue, 'assignment');
    return mapAsset(assignment.asset ?? assignment, [id]);
  });
  const tasks = (Array.isArray(detail.remediations) ? detail.remediations : []).map(mapTask);
  const provenance = array(item.provenance, 'vulnerability.provenance').map(mapProvenance);
  if (provenance.length === 0) throw new ApiBoundaryError('Vulnerability provenance was empty', 'schema');
  const severity = enumValue(item.severity, ['NONE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN'] as const, 'UNKNOWN') as Severity;
  const state = enumValue(item.officialState, ['DORMANT', 'WATCHLIST', 'CRITICAL', 'KNOWN_EXPLOITED', 'REMEDIATION_IN_PROGRESS', 'REMEDIATED', 'REOPENED'] as const, 'DORMANT');
  const remediationAvailable = boolean(item.remediationAvailable);
  const relationships = (Array.isArray(detail.relationships) ? detail.relationships : []).map((relationshipValue) => {
    const relationship = record(relationshipValue, 'relationship');
    const asset = affectedAssets.find((candidate) => candidate.id === relationship.assetId);
    return `${text(relationship.relationship, 'relationship.type', 'AFFECTED')} · ${asset?.name ?? text(relationship.assetId, 'relationship.assetId', 'asset')}`;
  });
  return {
    id,
    summary: text(item.summary, 'vulnerability.summary'),
    description: typeof item.description === 'string' ? item.description : '',
    vendor: typeof item.vendor === 'string' ? item.vendor : 'Unknown vendor',
    product: typeof item.product === 'string' ? item.product : 'Unknown product',
    publishedAt: isoTimestamp(item.publishedAt),
    cvss: nullableFinite(item.cvss),
    severity,
    epss: nullableFinite(item.epss),
    epssPercentile: nullableFinite(item.epssPercentile),
    isKev: boolean(item.isKev),
    exploitationEvidence: enumValue(item.exploitationEvidence, ['NONE', 'SUSPECTED', 'CONFIRMED'] as const, 'NONE'),
    officialState: state,
    remediationAvailable,
    remediationStatus: remediationStatus(tasks),
    remediationGuidance: remediationAvailable
      ? 'Test and apply the supported remediation, then attach verification evidence for every affected asset.'
      : 'Confirm vendor guidance and document a bounded compensating control while remediation is unavailable.',
    affectedAssets,
    relationships,
    provenance,
    priority: mapPriority(detail.priority ?? item.priority),
    fictionalPresentation: fictionalPresentation(state),
  };
}

const SOURCE_METADATA: Record<string, Pick<IntelSource, 'id' | 'name' | 'purpose' | 'url'>> = {
  NVD: { id: 'nvd', name: 'NIST National Vulnerability Database', purpose: 'CVE descriptions and CVSS metrics', url: 'https://nvd.nist.gov/' },
  CISA_KEV: { id: 'cisa-kev', name: 'CISA Known Exploited Vulnerabilities', purpose: 'Authoritative known-exploitation catalog', url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog' },
  FIRST_EPSS: { id: 'first-epss', name: 'FIRST EPSS', purpose: 'Probability estimates, not exploitation evidence', url: 'https://www.first.org/epss/' },
  OSV: { id: 'osv', name: 'OSV', purpose: 'Open-source package vulnerability context', url: 'https://osv.dev/' },
};

export function mapIntelSource(value: unknown): IntelSource {
  const item = record(value, 'intelligence source');
  const serverId = text(item.source ?? item.id, 'intelligence.source');
  const metadata = SOURCE_METADATA[serverId];
  if (!metadata) throw new ApiBoundaryError(`Unknown intelligence source ${serverId}`, 'schema');
  const serverStatus = text(item.status, 'intelligence.status', 'NEVER');
  const status: IntelSource['status'] = serverStatus === 'FRESH'
    ? 'HEALTHY'
    : serverStatus === 'CACHED' || serverStatus === 'STALE'
      ? 'STALE'
      : 'OFFLINE';
  // Only a successful retrieval is shown as "Retrieved"; a disabled, never-run, or failed source
  // must not borrow an attempt time or a demo timestamp.
  const lastRetrievedAt = typeof item.lastSuccessAt === 'string' && Number.isFinite(Date.parse(item.lastSuccessAt))
    ? new Date(item.lastSuccessAt).toISOString()
    : null;
  return {
    ...metadata,
    status,
    recordCount: Math.max(0, Math.round(finite(item.recordCount, 'intelligence.recordCount', 0))),
    lastRetrievedAt,
    ...(typeof item.cachedUntil === 'string' ? { nextRefreshAt: isoTimestamp(item.cachedUntil) } : {}),
    dataMode: serverStatus === 'CACHED' || serverStatus === 'STALE' ? 'cached' : 'live',
    note: typeof item.errorMessage === 'string'
      ? 'The source refresh failed safely; local workflows remain available.'
      : serverStatus === 'DISABLED'
        ? 'External retrieval is disabled by local privacy settings.'
        : 'Source status reported by the local defensive API.',
  };
}

export function mapAuditEvent(value: unknown, dataMode: DataMode = 'live'): AuditEvent {
  const item = record(value, 'audit event');
  const detail = typeof item.detail === 'string' ? item.detail : JSON.stringify(item.detail ?? {});
  return {
    id: text(item.id, 'audit.id'),
    actor: text(item.actor, 'audit.actor', 'local-system'),
    action: text(item.action, 'audit.action'),
    entityType: enumValue(item.entityType, ['vulnerability', 'remediation', 'asset', 'settings', 'intelligence'] as const, 'vulnerability'),
    entityId: text(item.entityId, 'audit.entityId'),
    timestamp: isoTimestamp(item.createdAt ?? item.timestamp),
    detail: detail.slice(0, 2_000),
    dataMode,
  };
}

// Simulator option -> explicit POST /api/simulations strategy. The server runs each value against
// a standard-patch baseline at the entered delay (simulationStrategySchema in
// packages/server/src/domain.ts), and lib/simulation.ts applies the same mapping offline:
//   ACCELERATED_PATCH    "Accelerated patch"    -> shared profile ACCELERATED_PATCH
//   ISOLATE_THEN_PATCH   "Isolate, then patch"  -> shared profile PATCH_AND_ISOLATE
//   COMPENSATING_CONTROL "Compensating control" -> shared profile CONTROL_HARDENING
//   RISK_ACCEPTANCE      "Risk acceptance"      -> no change from the baseline (0% reduction)
export function strategyToServer(strategy: SimulationStrategy): 'ACCELERATED_PATCH' | 'ISOLATE_THEN_PATCH' | 'COMPENSATING_CONTROL' | 'RISK_ACCEPTANCE' {
  switch (strategy) {
    case 'ACCELERATED_PATCH': return 'ACCELERATED_PATCH';
    case 'ISOLATE_THEN_PATCH': return 'ISOLATE_THEN_PATCH';
    case 'COMPENSATING_CONTROL': return 'COMPENSATING_CONTROL';
    case 'RISK_ACCEPTANCE': return 'RISK_ACCEPTANCE';
  }
}

// API strategy -> simulator option. Legacy values map to the option that runs the same shared
// model profile: IMMEDIATE_PATCH -> PATCH_AND_ISOLATE, STAGED_PATCH -> ACCELERATED_PATCH,
// MONITOR_ONLY -> the baseline. SEGMENTATION_FIRST (network isolation only) and unknown values have
// no simulator option, so the response is rejected instead of being shown under another name.
export function strategyFromServer(value: unknown): SimulationStrategy {
  switch (value) {
    case 'ACCELERATED_PATCH':
    case 'STAGED_PATCH':
      return 'ACCELERATED_PATCH';
    case 'ISOLATE_THEN_PATCH':
    case 'IMMEDIATE_PATCH':
      return 'ISOLATE_THEN_PATCH';
    case 'COMPENSATING_CONTROL':
      return 'COMPENSATING_CONTROL';
    case 'RISK_ACCEPTANCE':
    case 'MONITOR_ONLY':
      return 'RISK_ACCEPTANCE';
    default:
      throw new ApiBoundaryError('Simulation strategy has no simulator option', 'schema');
  }
}

// Maps the API result for one strategy. "Estimated remediation" and the solid chart line come from
// the selected strategy's own outcome, the dashed line from the baseline outcome. Nothing is
// derived from the reduction percentage; a response without both outcomes is rejected.
export function mapSimulationResult(value: unknown): SimulationResult {
  const item = record(value, 'simulation result');
  if (item.label !== 'Hypothetical simulation — not exploitation evidence.') {
    throw new ApiBoundaryError('Simulation safety label was missing', 'schema');
  }
  const outcome = (outcomeValue: unknown, label: string) => {
    const entry = record(outcomeValue, label);
    return {
      days: Math.max(0, Math.round(finite(entry.estimatedRemediationDays, `${label} remediation days`))),
      accumulatedExposure: Math.max(0, finite(entry.accumulatedExposure, `${label} accumulated exposure`)),
      impactTier: enumValue(entry.simulatedBusinessImpact, ['LOW', 'MODERATE', 'HIGH', 'SEVERE'] as const, 'LOW'),
      trajectory: array(entry.trajectory, `${label} trajectory`).map((pointValue) => {
        const point = record(pointValue, `${label} trajectory point`);
        return {
          day: Math.max(0, Math.round(finite(point.day, `${label} trajectory day`))),
          dailyExposure: Math.max(0, finite(point.dailyExposure, `${label} daily exposure`)),
        };
      }),
    };
  };
  const baseline = outcome(item.baseline, 'simulation baseline');
  const selected = outcome(item.selected, 'simulation selected outcome');
  if (
    baseline.trajectory.length !== selected.trajectory.length
    || baseline.trajectory.some((point, index) => point.day !== selected.trajectory[index]?.day)
  ) {
    throw new ApiBoundaryError('Simulation trajectories did not cover the same days', 'schema');
  }
  return {
    label: item.label,
    strategy: strategyFromServer(item.strategy),
    affectedSystems: Array.isArray(item.affectedSystems) ? item.affectedSystems.length : 0,
    impactTier: selected.impactTier,
    estimatedRemediationDays: selected.days,
    baselineRemediationDays: baseline.days,
    accumulatedBaseline: baseline.accumulatedExposure,
    accumulatedStrategy: selected.accumulatedExposure,
    reductionPercent: Math.min(100, Math.max(0, finite(item.reductionPercent, 'simulation reduction percent'))),
    trajectory: baseline.trajectory.map((point, index) => ({
      day: point.day,
      baselineExposure: point.dailyExposure,
      strategyExposure: selected.trajectory[index]?.dailyExposure ?? 0,
    })),
    dataMode: 'synthetic',
  };
}

function mapAiResponse(value: unknown, vulnerability: Vulnerability, mode: AiMode): AiResult {
  const item = record(value, 'AI response');
  const answer = text(item.answer, 'AI answer');
  const checklist = answer.split('\n').filter((line) => /^\d+\.\s/u.test(line)).map((line) => line.replace(/^\d+\.\s*/u, '')).slice(0, 8);
  const citations: AiCitation[] = (Array.isArray(item.citations) ? item.citations : []).map((citationValue) => {
    const citation = record(citationValue, 'AI citation');
    return {
      sourceName: text(citation.sourceName, 'citation.sourceName'),
      sourceRecordId: text(citation.sourceRecordId, 'citation.sourceRecordId'),
      retrievedAt: isoTimestamp(citation.retrievedAt),
      ...(safeHttpsUrl(citation.sourceUrl) ? { sourceUrl: safeHttpsUrl(citation.sourceUrl) } : {}),
    };
  });
  return {
    provider: text(item.provider, 'AI provider'),
    dataMode: inferredMode([vulnerability]),
    generatedAt: isoTimestamp(item.generatedAt),
    title: `${mode === 'EXECUTIVE' ? 'Executive brief' : mode === 'REMEDIATION' ? 'Remediation plan' : mode === 'EVIDENCE' ? 'Evidence review' : 'Analyst explanation'} · ${vulnerability.id}`,
    summary: answer.split('\n').find((line) => line.trim().length > 0)?.slice(0, 500) ?? vulnerability.summary,
    sections: [{ heading: 'Grounded defensive analysis', body: answer }],
    checklist: checklist.length > 0 ? checklist : ['Review the cited source record.', 'Confirm affected assets.', 'Record verification evidence before closure.'],
    uncertainty: Array.isArray(item.uncertainty) ? item.uncertainty.filter((entry): entry is string => typeof entry === 'string') : [],
    citations,
  };
}

async function requestJson(path: string, init: RequestInit = {}): Promise<unknown> {
  // The hosted static demo never contacts a server; every caller falls back to labeled browser data.
  if (isStaticDemo()) throw new ApiBoundaryError('The static browser demo makes no API requests', 'network');
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
      credentials: 'same-origin',
      signal: controller.signal,
    });
    if (!response.ok) throw new ApiBoundaryError(`Local API rejected the request (${response.status})`, 'http', response.status);
    const contentLength = Number(response.headers.get('content-length') ?? 0);
    if (contentLength > RESPONSE_LIMIT) throw new ApiBoundaryError('Response exceeded the client size limit', 'schema');
    const textBody = await response.text();
    if (new TextEncoder().encode(textBody).byteLength > RESPONSE_LIMIT) throw new ApiBoundaryError('Response exceeded the client size limit', 'schema');
    try {
      return textBody ? JSON.parse(textBody) as unknown : {};
    } catch {
      throw new ApiBoundaryError('Local API returned invalid JSON', 'schema');
    }
  } catch (error) {
    if (error instanceof ApiBoundaryError) throw error;
    const timedOut = error instanceof DOMException && error.name === 'AbortError';
    throw new ApiBoundaryError(timedOut ? 'Local API request timed out' : 'Local API unavailable', timedOut ? 'timeout' : 'network');
  } finally {
    window.clearTimeout(timeout);
  }
}

async function localDataMode(): Promise<DataMode> {
  // Assets, tasks, audit events, and source health carry no provenance of their own. Label them
  // the way the shell banner does: if the local database holds synthetic seed records, they are
  // demonstration data; otherwise they are local records. An unreadable health check stays
  // conservative.
  try {
    const payload = record(await requestJson('/api/health'), 'health');
    return finite(payload.syntheticRecords, 'health.syntheticRecords', 0) > 0 ? 'synthetic' : 'local';
  } catch {
    return 'synthetic';
  }
}

function synthetic<T>(data: T, notice = isStaticDemo() ? STATIC_DEMO_NOTICE : FALLBACK_NOTICE): ApiResult<T> {
  return { data, mode: 'synthetic', connected: false, notice };
}

// A remediation change applied by the browser sandbox (lib/sandbox.ts); never a persisted write.
function sandboxResult(outcome: SandboxOutcome): ApiResult<RemediationTask> {
  return { data: outcome.task, mode: 'synthetic', connected: false, notice: sandboxChangeNotice(outcome) };
}

function inferredMode(vulnerabilities: Vulnerability[]): DataMode {
  if (vulnerabilities.length > 0 && vulnerabilities.every((item) => item.provenance.some((source) => source.kind === 'synthetic-seed'))) return 'synthetic';
  const kinds = new Set(vulnerabilities.flatMap((item) => item.provenance.map((source) => source.kind)));
  if (kinds.has('live')) return 'live';
  if (kinds.has('cached-live')) return 'cached';
  return 'local';
}

function dueDateForServer(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) return `${value}T23:59:59.000Z`;
  return isoTimestamp(value);
}

function mapSettings(value: unknown): AppSettings {
  const item = record(value, 'settings');
  const weights = record(item.weights, 'settings.weights');
  return {
    reducedMotion: boolean(item.reducedMotion),
    humorEnabled: boolean(item.humorEnabled, true),
    liveFeedsEnabled: boolean(item.liveFeedsEffective),
    scoringWeights: {
      exploitation: finite(weights.exploitation, 'settings.weights.exploitation', 30),
      epss: finite(weights.epss, 'settings.weights.epss', 18),
      cvss: finite(weights.cvss, 'settings.weights.cvss', 14),
      asset: finite(weights.assetCriticality, 'settings.weights.assetCriticality', 16),
      exposure: finite(weights.exposure, 'settings.weights.exposure', 14),
      remediation: finite(weights.remediationAvailability, 'settings.weights.remediationAvailability', 4),
      controls: finite(weights.controls, 'settings.weights.controls', 4),
    },
  };
}

export const apiClient = {
  async connection(): Promise<ApiResult<{ online: boolean; checkedAt: string; detail: string }>> {
    if (isStaticDemo()) {
      return synthetic({ online: false, checkedAt: DEMO_REFERENCE_TIME, detail: 'Static browser demo; no server, live feed, or AI provider is contacted.' });
    }
    try {
      const payload = record(await requestJson('/api/health'), 'health');
      const syntheticRecords = Math.max(0, Math.round(finite(payload.syntheticRecords, 'health.syntheticRecords', 0)));
      // With feeds off, a database without synthetic records holds local records, not a feed cache.
      const mode: DataMode = syntheticRecords > 0 ? 'synthetic' : payload.mode === 'OFFLINE' ? 'local' : 'live';
      return {
        data: {
          online: true,
          checkedAt: isoTimestamp(payload.time),
          detail: syntheticRecords > 0
            ? `Local API connected in offline-feed mode with ${syntheticRecords} clearly labeled synthetic records.`
            : payload.mode === 'OFFLINE' ? 'Local API connected; external feeds are disabled.' : 'Local API connected.',
        },
        mode,
        connected: true,
      };
    } catch {
      return synthetic({ online: false, checkedAt: DEMO_REFERENCE_TIME, detail: 'Server unavailable; local demo engine active.' });
    }
  },

  // Browser fallback and static demo serve the synthetic records with browser sandbox changes applied.
  async vulnerabilities(): Promise<ApiResult<Vulnerability[]>> {
    if (isStaticDemo()) return synthetic(sandboxVulnerabilities());
    try {
      const payload = record(await requestJson('/api/vulnerabilities?pageSize=48'), 'vulnerability page');
      const items = array(payload.items, 'vulnerability items').map(mapVulnerabilityDetail);
      return { data: items, mode: inferredMode(items), connected: true };
    } catch {
      return synthetic(sandboxVulnerabilities());
    }
  },

  async assets(): Promise<ApiResult<Asset[]>> {
    try {
      const [pageValue, mode] = await Promise.all([requestJson('/api/assets?pageSize=200'), localDataMode()]);
      const payload = record(pageValue, 'asset page');
      const items = array(payload.items, 'asset items').map((item) => mapAsset(item, inventoryVulnerabilityIds(item)));
      return { data: items, mode, connected: true };
    } catch {
      return synthetic(demoAssets);
    }
  },

  async remediations(): Promise<ApiResult<RemediationTask[]>> {
    if (isStaticDemo()) return synthetic(sandboxTasks());
    try {
      const [pageValue, mode] = await Promise.all([requestJson('/api/remediations?pageSize=200'), localDataMode()]);
      const payload = record(pageValue, 'remediation page');
      const items = array(payload.items, 'remediation items').map(mapTask);
      return { data: items, mode, connected: true };
    } catch {
      return synthetic(sandboxTasks());
    }
  },

  async intelligence(): Promise<ApiResult<IntelSource[]>> {
    try {
      const [statusValue, localMode] = await Promise.all([requestJson('/api/intelligence/status'), localDataMode()]);
      const payload = record(statusValue, 'intelligence status');
      const items = array(payload.sources, 'intelligence sources').map(mapIntelSource);
      // "Live source" only when a source actually returned fresh data; disabled or never-fetched
      // sources fall back to the local database label.
      const mode: DataMode = items.some((item) => item.dataMode === 'cached')
        ? 'cached'
        : items.some((item) => item.status === 'HEALTHY') ? 'live' : localMode;
      return { data: items, mode, connected: true };
    } catch {
      return synthetic(demoIntelSources);
    }
  },

  async refreshIntelligence(): Promise<ApiResult<IntelSource[]>> {
    await requestJson('/api/intelligence/refresh', {
      method: 'POST',
      body: JSON.stringify({ sources: ['NVD', 'CISA_KEV', 'FIRST_EPSS', 'OSV'] }),
    });
    return this.intelligence();
  },

  async audit(): Promise<ApiResult<AuditEvent[]>> {
    try {
      const [pageValue, mode] = await Promise.all([requestJson('/api/audit?pageSize=200'), localDataMode()]);
      const payload = record(pageValue, 'audit page');
      const items = array(payload.items, 'audit events').map((item) => mapAuditEvent(item, mode));
      return { data: items, mode, connected: true };
    } catch {
      // Browser sandbox changes are audited too, ahead of the demo events.
      return synthetic(sandboxAuditTrail());
    }
  },

  async simulate(input: SimulationInput): Promise<ApiResult<SimulationResult>> {
    try {
      // deterministicSimulation (lib/simulation.ts) translates the inputs the same way offline.
      const systems = Array.from({ length: Math.max(1, Math.min(500, Math.round(input.systemCount))) }, (_, index) => `Synthetic modeled system ${index + 1}`);
      const payload = await requestJson('/api/simulations', {
        method: 'POST',
        body: JSON.stringify({
          priority: 82,
          patchDelayDays: input.patchDelayDays,
          internetExposure: input.internetExposure > 0,
          businessCriticality: input.businessCriticality,
          controls: input.controlEffectiveness > 0
            ? [{ name: 'Scenario compensating control', effectiveness: input.controlEffectiveness, notes: 'Synthetic simulation input only.' }]
            : [],
          strategy: strategyToServer(input.strategy),
          affectedSystems: systems,
        }),
      });
      const result = mapSimulationResult(payload);
      // Never show an outcome under a strategy name other than the one that was selected.
      if (result.strategy !== input.strategy) throw new ApiBoundaryError('Simulation strategy did not match the request', 'schema');
      // The scenario is built from synthetic modeled systems, so the result is never a live source.
      return { data: result, mode: 'synthetic', connected: true };
    } catch {
      return synthetic(deterministicSimulation(input), 'The API simulator is unavailable. The pure local deterministic model produced this result.');
    }
  },

  async analyze(vulnerability: Vulnerability, mode: AiMode, focus: string): Promise<ApiResult<AiResult>> {
    try {
      const payload = await requestJson('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          vulnerabilityId: vulnerability.id,
          question: focus.trim().slice(0, 1_000) || 'Explain this vulnerability and recommend defensive next steps.',
          audience: mode === 'EXECUTIVE' ? 'EXECUTIVE' : 'ANALYST',
          format: mode === 'EXECUTIVE' ? 'EXECUTIVE_SUMMARY' : mode === 'REMEDIATION' ? 'CHECKLIST' : 'EXPLANATION',
        }),
      });
      return { data: mapAiResponse(payload, vulnerability, mode), mode: inferredMode([vulnerability]), connected: true };
    } catch {
      return synthetic(deterministicAiAnalysis(vulnerability, mode, focus), 'The local API analysis route is unavailable. The grounded browser fallback answered instead.');
    }
  },

  // sandbox: true (the API is not connected) applies the change in the browser sandbox instead of
  // the API; it throws SandboxRejection where the server would reject the change.
  async updateRemediation(task: RemediationTask, options: { sandbox?: boolean } = {}): Promise<ApiResult<RemediationTask>> {
    if (options.sandbox || isStaticDemo()) {
      return sandboxResult(applySandboxTransition({
        taskId: task.id,
        status: task.status,
        verificationEvidence: task.verificationEvidence,
        control: task.control,
      }));
    }
    const payload = await requestJson('/api/remediations', {
      method: 'PATCH',
      body: JSON.stringify({
        id: task.id,
        owner: task.owner,
        dueDate: dueDateForServer(task.dueAt),
        notes: task.notes,
        status: task.status,
        controls: task.control ? [{ name: task.control, effectiveness: 0.5, notes: 'Recorded through the remediation UI.' }] : [],
        verificationEvidence: task.verificationEvidence ?? null,
      }),
    });
    return { data: mapTask(payload), mode: 'live', connected: true };
  },

  async createRemediation(task: RemediationTask, options: { sandbox?: boolean } = {}): Promise<ApiResult<RemediationTask>> {
    if (options.sandbox || isStaticDemo()) {
      return sandboxResult(createSandboxTask({
        vulnerabilityId: task.vulnerabilityId,
        assetId: task.assetId,
        owner: task.owner,
        dueAt: task.dueAt,
        notes: task.notes,
        status: task.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'OPEN',
        control: task.control,
      }));
    }
    const payload = await requestJson('/api/remediations', {
      method: 'POST',
      body: JSON.stringify({
        vulnerabilityId: task.vulnerabilityId,
        assetId: task.assetId || null,
        owner: task.owner,
        dueDate: dueDateForServer(task.dueAt),
        notes: task.notes,
        status: task.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'OPEN',
        controls: task.control ? [{ name: task.control, effectiveness: 0.5, notes: 'Recorded through the remediation UI.' }] : [],
      }),
    });
    return { data: mapTask(payload), mode: 'live', connected: true };
  },

  async settings(): Promise<ApiResult<AppSettings>> {
    const payload = await requestJson('/api/settings');
    return { data: mapSettings(payload), mode: 'live', connected: true };
  },

  async updateSettings(update: Partial<AppSettings>): Promise<ApiResult<AppSettings>> {
    const weights = update.scoringWeights;
    const payload = await requestJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        ...(update.reducedMotion !== undefined ? { reducedMotion: update.reducedMotion } : {}),
        ...(update.humorEnabled !== undefined ? { humorEnabled: update.humorEnabled } : {}),
        ...(update.liveFeedsEnabled !== undefined ? { liveFeedsEnabled: update.liveFeedsEnabled } : {}),
        ...(weights ? {
          weights: {
            exploitation: weights.exploitation,
            epss: weights.epss,
            cvss: weights.cvss,
            assetCriticality: weights.asset,
            exposure: weights.exposure,
            remediationAvailability: weights.remediation,
            controls: weights.controls,
          },
        } : {}),
      }),
    });
    return { data: mapSettings(payload), mode: 'live', connected: true };
  },
};
