import { z } from 'zod';
import { cveIdSchema } from '../domain.js';
import type { AdapterResult, BoundedJsonClient, NormalizedIntelligence, ThreatAdapter, ThreatQuery } from './types.js';

const kevEntrySchema = z.object({
  cveID: cveIdSchema,
  vendorProject: z.string().max(300),
  product: z.string().max(300),
  vulnerabilityName: z.string().max(2_000),
  dateAdded: z.string(),
  shortDescription: z.string().max(20_000),
  requiredAction: z.string().max(8_000),
  dueDate: z.string(),
  knownRansomwareCampaignUse: z.string().optional(),
  notes: z.string().max(8_000).optional(),
}).passthrough();
export const cisaKevEnvelopeSchema = z.object({
  catalogVersion: z.string().optional(),
  dateReleased: z.string().optional(),
  vulnerabilities: z.array(kevEntrySchema).max(10_000),
}).passthrough();

function dateOnlyToIso(value: string): string | undefined {
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isNaN(timestamp) ? undefined : new Date(timestamp).toISOString();
}

export function parseCisaKev(payload: unknown, retrievedAt: string): NormalizedIntelligence[] {
  const envelope = cisaKevEnvelopeSchema.parse(payload);
  return envelope.vulnerabilities.map((entry) => ({
    id: entry.cveID,
    summary: entry.vulnerabilityName,
    description: entry.shortDescription,
    vendor: entry.vendorProject,
    product: entry.product,
    updatedAt: dateOnlyToIso(entry.dateAdded) ?? null,
    isKev: true,
    exploitationEvidence: 'CONFIRMED',
    exploitationEvidenceSource: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
    remediationAvailable: entry.requiredAction.trim().length > 0,
    retrievedAt,
    provenance: [{
      sourceName: 'CISA KEV',
      sourceUrl: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
      sourceRecordId: entry.cveID,
      retrievedAt,
      ...(dateOnlyToIso(entry.dateAdded) ? { updatedAt: dateOnlyToIso(entry.dateAdded) } : {}),
      synthetic: false,
    }],
  }));
}

export class CisaKevAdapter implements ThreatAdapter {
  public readonly source = 'CISA_KEV' as const;

  public async fetch(_query: ThreatQuery, client: BoundedJsonClient): Promise<AdapterResult> {
    const response = await client.request({
      source: this.source,
      cacheKey: 'CISA_KEV:catalog',
      url: new URL('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'),
      ttlMs: 6 * 60 * 60 * 1_000,
    });
    return {
      source: this.source,
      records: parseCisaKev(response.payload, response.retrievedAt),
      mode: response.mode,
      retrievedAt: response.retrievedAt,
      expiresAt: response.expiresAt,
    };
  }
}
