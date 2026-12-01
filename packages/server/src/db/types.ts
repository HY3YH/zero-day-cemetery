import type {
  Asset,
  CompensatingControl,
  ExploitationEvidence,
  OfficialState,
  PriorityWeights,
  Provenance,
  Remediation,
  RemediationStatus,
  Severity,
  Vulnerability,
} from '../domain.js';

export interface VulnerabilityRow {
  id: string;
  summary: string;
  description: string;
  vendor: string | null;
  product: string | null;
  published_at: string | null;
  updated_at: string | null;
  retrieved_at: string;
  cvss: number | null;
  severity: Severity;
  epss: number | null;
  epss_percentile: number | null;
  is_kev: 0 | 1;
  exploitation_evidence: ExploitationEvidence;
  exploitation_evidence_source: string | null;
  official_state: OfficialState;
  remediation_available: 0 | 1;
  provenance_json: string;
  created_at: string;
}

export interface AssetRow {
  id: string;
  name: string;
  criticality: number;
  environment: string;
  owner: string;
  exposure: Asset['exposure'];
  controls_json: string;
  created_at: string;
  updated_at: string;
  vulnerability_count?: number;
  vulnerability_ids?: string | null;
}

export interface RemediationRow {
  id: string;
  vulnerability_id: string;
  asset_id: string | null;
  owner: string;
  due_date: string;
  notes: string;
  status: RemediationStatus;
  controls_json: string;
  verification_evidence: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditRow {
  sequence: number;
  id: string;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: string;
  detail_json: string;
  created_at: string;
}

export interface SourceHealthRow {
  source: string;
  status: 'NEVER' | 'FRESH' | 'CACHED' | 'STALE' | 'ERROR' | 'DISABLED';
  last_attempt_at: string | null;
  last_success_at: string | null;
  record_count: number;
  cached_until: string | null;
  error_message: string | null;
}

export interface SettingsRow {
  weights_json: string;
  reduced_motion: 0 | 1;
  humor_enabled: 0 | 1;
  live_feeds_enabled: 0 | 1;
  updated_at: string;
}

export interface CacheRow {
  cache_key: string;
  source: string;
  payload_json: string;
  sha256: string;
  retrieved_at: string;
  expires_at: string;
}

export interface StoredSettings {
  weights: PriorityWeights;
  reducedMotion: boolean;
  humorEnabled: boolean;
  liveFeedsEnabled: boolean;
  updatedAt: string;
}

export interface Assignment {
  vulnerabilityId: string;
  assetId: string;
  relationship: 'AFFECTED' | 'POTENTIALLY_AFFECTED' | 'REMEDIATED';
  assignedAt: string;
  asset: Asset;
}

export type { Asset, CompensatingControl, Provenance, Remediation, Vulnerability };
