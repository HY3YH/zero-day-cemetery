import { z } from 'zod';
import { cveIdSchema } from '../domain.js';
import type { AdapterResult, BoundedJsonClient, NormalizedIntelligence, ThreatAdapter, ThreatQuery } from './types.js';

const probabilityString = z.union([z.string(), z.number()]).transform((value, context) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected probability between 0 and 1' });
    return z.NEVER;
  }
  return number;
});
const epssEntrySchema = z.object({
  cve: cveIdSchema,
  epss: probabilityString,
  percentile: probabilityString,
  date: z.string().optional(),
}).passthrough();
export const epssEnvelopeSchema = z.object({ data: z.array(epssEntrySchema).max(2_000) }).passthrough();

export function parseEpss(payload: unknown, retrievedAt: string): NormalizedIntelligence[] {
  const envelope = epssEnvelopeSchema.parse(payload);
  return envelope.data.map((entry) => ({
    id: entry.cve,
    epss: entry.epss,
    epssPercentile: entry.percentile,
    retrievedAt,
    provenance: [{
      sourceName: 'FIRST EPSS',
      sourceUrl: 'https://www.first.org/epss/',
      sourceRecordId: `${entry.cve}:${entry.date ?? retrievedAt.slice(0, 10)}`,
      retrievedAt,
      synthetic: false,
    }],
  }));
}

export class EpssAdapter implements ThreatAdapter {
  public readonly source = 'FIRST_EPSS' as const;

  public async fetch(query: ThreatQuery, client: BoundedJsonClient): Promise<AdapterResult> {
    const ids = [...new Set(query.cveIds ?? [])].slice(0, 100);
    if (ids.length === 0) {
      const timestamp = new Date().toISOString();
      return { source: this.source, records: [], mode: 'LIVE', retrievedAt: timestamp, expiresAt: timestamp };
    }
    const url = new URL('https://api.first.org/data/v1/epss');
    url.searchParams.set('cve', ids.join(','));
    const response = await client.request({
      source: this.source,
      cacheKey: `FIRST_EPSS:${ids.sort().join(',')}`,
      url,
      ttlMs: 24 * 60 * 60 * 1_000,
    });
    return {
      source: this.source,
      records: parseEpss(response.payload, response.retrievedAt),
      mode: response.mode,
      retrievedAt: response.retrievedAt,
      expiresAt: response.expiresAt,
    };
  }
}
