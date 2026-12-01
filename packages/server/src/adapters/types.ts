import type { Vulnerability } from '../domain.js';

export const threatSources = ['NVD', 'CISA_KEV', 'FIRST_EPSS', 'OSV'] as const;
export type ThreatSource = (typeof threatSources)[number];

export interface ThreatQuery {
  cveIds?: readonly string[];
  limit?: number;
}

export interface NormalizedIntelligence {
  id: string;
  retrievedAt: string;
  provenance: Vulnerability['provenance'];
  summary?: string;
  description?: string;
  vendor?: string | null;
  product?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
  cvss?: number | null;
  severity?: Vulnerability['severity'];
  epss?: number | null;
  epssPercentile?: number | null;
  isKev?: boolean;
  exploitationEvidence?: Vulnerability['exploitationEvidence'];
  exploitationEvidenceSource?: string | null;
  remediationAvailable?: boolean;
}

export interface AdapterResult {
  source: ThreatSource;
  records: NormalizedIntelligence[];
  mode: 'LIVE' | 'CACHE' | 'STALE_CACHE';
  retrievedAt: string;
  expiresAt: string;
}

export interface ThreatAdapter {
  readonly source: ThreatSource;
  fetch(query: ThreatQuery, client: BoundedJsonClient): Promise<AdapterResult>;
}

export interface JsonRequest {
  source: ThreatSource;
  cacheKey: string;
  url: URL;
  method?: 'GET' | 'POST';
  headers?: Readonly<Record<string, string>>;
  body?: unknown;
  ttlMs: number;
}

export interface JsonResponse {
  payload: unknown;
  mode: AdapterResult['mode'];
  retrievedAt: string;
  expiresAt: string;
}

export interface BoundedJsonClient {
  request(input: JsonRequest): Promise<JsonResponse>;
}
