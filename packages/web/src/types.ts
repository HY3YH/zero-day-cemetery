export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE' | 'UNKNOWN';
export type OfficialState =
  | 'DORMANT'
  | 'WATCHLIST'
  | 'CRITICAL'
  | 'KNOWN_EXPLOITED'
  | 'REMEDIATION_IN_PROGRESS'
  | 'REMEDIATED'
  | 'REOPENED';
export type ExploitationEvidence = 'NONE' | 'SUSPECTED' | 'CONFIRMED';
export type Exposure = 'INTERNAL' | 'LIMITED' | 'INTERNET';
export type TaskStatus = 'OPEN' | 'IN_PROGRESS' | 'VERIFYING' | 'VERIFIED' | 'FAILED' | 'CANCELLED';
/** live: from a feed adapter; cached: served from the feed cache; local: imported or entered locally; synthetic: demo data. */
export type DataMode = 'live' | 'cached' | 'synthetic' | 'local';

export interface Control {
  id: string;
  name: string;
  effectiveness: number;
  detail: string;
}

export interface Asset {
  id: string;
  name: string;
  environment: 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT';
  owner: string;
  criticality: 1 | 2 | 3 | 4 | 5;
  exposure: Exposure;
  controls: Control[];
  vulnerabilityIds: string[];
}

export interface Provenance {
  sourceName: string;
  sourceRecordId: string;
  sourceUrl?: string;
  retrievedAt: string;
  updatedAt: string;
  kind: 'synthetic-seed' | 'cached-live' | 'live' | 'local-import';
}

export interface PriorityFactor {
  key: 'exploitation' | 'epss' | 'cvss' | 'asset' | 'exposure' | 'remediation' | 'controls';
  label: string;
  rawValue: number | null;
  weight: number;
  contribution: number;
  evidence: string;
}

export interface PriorityResult {
  score: number;
  category: 'IMMEDIATE' | 'HIGH' | 'PLANNED' | 'MONITOR';
  factors: PriorityFactor[];
}

export interface Vulnerability {
  id: string;
  summary: string;
  description: string;
  vendor: string;
  product: string;
  publishedAt: string;
  cvss: number | null;
  severity: Severity;
  epss: number | null;
  epssPercentile: number | null;
  isKev: boolean;
  exploitationEvidence: ExploitationEvidence;
  officialState: OfficialState;
  remediationAvailable: boolean;
  remediationStatus: TaskStatus | 'UNASSIGNED';
  remediationGuidance: string;
  affectedAssets: Asset[];
  relationships: string[];
  provenance: Provenance[];
  priority: PriorityResult;
  fictionalPresentation: string;
}

export interface RemediationTask {
  id: string;
  vulnerabilityId: string;
  assetId: string;
  owner: string;
  dueAt: string;
  notes: string;
  status: TaskStatus;
  control?: string;
  verificationEvidence?: string;
  updatedAt: string;
}

export interface IntelSource {
  id: 'nvd' | 'cisa-kev' | 'first-epss' | 'osv';
  name: string;
  purpose: string;
  status: 'HEALTHY' | 'STALE' | 'OFFLINE' | 'DEMO';
  recordCount: number;
  /** Time of the last successful retrieval; null when the source has never returned data. */
  lastRetrievedAt: string | null;
  nextRefreshAt?: string;
  url: string;
  dataMode: DataMode;
  note: string;
}

export interface AuditEvent {
  id: string;
  actor: string;
  action: string;
  entityType: 'vulnerability' | 'remediation' | 'asset' | 'settings' | 'intelligence';
  entityId: string;
  timestamp: string;
  detail: string;
  dataMode: DataMode;
}

export type SimulationStrategy = 'ACCELERATED_PATCH' | 'ISOLATE_THEN_PATCH' | 'COMPENSATING_CONTROL' | 'RISK_ACCEPTANCE';

export interface SimulationInput {
  patchDelayDays: number;
  internetExposure: number;
  businessCriticality: number;
  controlEffectiveness: number;
  strategy: SimulationStrategy;
  systemCount: number;
}

/** One modeled day. Each value comes from its own outcome's per-day exposure. */
export interface SimulationPoint {
  day: number;
  /** Baseline: standard patching after the entered patch delay. */
  baselineExposure: number;
  /** The selected strategy. */
  strategyExposure: number;
}

export interface SimulationResult {
  label: 'Hypothetical simulation — not exploitation evidence.';
  /** The selected strategy; the outcome fields below describe it unless named baseline. */
  strategy: SimulationStrategy;
  affectedSystems: number;
  impactTier: 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE';
  estimatedRemediationDays: number;
  baselineRemediationDays: number;
  accumulatedBaseline: number;
  accumulatedStrategy: number;
  /** (baseline − selected) / baseline × 100 over accumulated exposure, clamped to [0, 100]. */
  reductionPercent: number;
  trajectory: SimulationPoint[];
  dataMode: DataMode;
}

export interface AiCitation {
  sourceName: string;
  sourceRecordId: string;
  retrievedAt: string;
  sourceUrl?: string;
}

export interface AiResult {
  provider: string;
  dataMode: DataMode;
  generatedAt: string;
  title: string;
  summary: string;
  sections: Array<{ heading: string; body: string }>;
  checklist: string[];
  uncertainty: string[];
  citations: AiCitation[];
}

export interface ApiResult<T> {
  data: T;
  mode: DataMode;
  connected: boolean;
  notice?: string;
}

export interface ScoringWeights {
  exploitation: number;
  epss: number;
  cvss: number;
  asset: number;
  exposure: number;
  remediation: number;
  controls: number;
}

export interface AppSettings {
  reducedMotion: boolean;
  humorEnabled: boolean;
  liveFeedsEnabled: boolean;
  scoringWeights: ScoringWeights;
}

export type PageId = 'cemetery' | 'intelligence' | 'simulator' | 'gravedigger' | 'remediation' | 'assets' | 'reports' | 'settings';
