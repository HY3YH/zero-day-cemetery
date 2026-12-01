import { z } from 'zod';
import { cveIdSchema } from '../domain.js';
import type { AdapterResult, BoundedJsonClient, NormalizedIntelligence, ThreatAdapter, ThreatQuery } from './types.js';

const eventSchema = z.object({ fixed: z.string().optional(), introduced: z.string().optional(), last_affected: z.string().optional() }).passthrough();
const affectedSchema = z.object({
  package: z.object({ ecosystem: z.string(), name: z.string() }).passthrough().optional(),
  ranges: z.array(z.object({ events: z.array(eventSchema).max(1_000) }).passthrough()).max(100).optional(),
}).passthrough();
export const osvRecordSchema = z.object({
  id: z.string().max(240),
  aliases: z.array(z.string().max(240)).max(200).optional(),
  summary: z.string().max(2_000).optional(),
  details: z.string().max(20_000).optional(),
  modified: z.string().datetime({ offset: true }),
  published: z.string().datetime({ offset: true }).optional(),
  affected: z.array(affectedSchema).max(1_000).optional(),
}).passthrough();

export function parseOsv(payload: unknown, retrievedAt: string): NormalizedIntelligence[] {
  const record = osvRecordSchema.parse(payload);
  const cveId = [record.id, ...(record.aliases ?? [])]
    .map((item) => cveIdSchema.safeParse(item))
    .find((item) => item.success);
  if (!cveId?.success) return [];
  const firstPackage = record.affected?.find((item) => item.package)?.package;
  const fixed = record.affected?.some((affected) =>
    affected.ranges?.some((range) => range.events.some((event) => Boolean(event.fixed))),
  ) ?? false;
  return [{
    id: cveId.data,
    ...(record.summary ? { summary: record.summary } : {}),
    ...(record.details ? { description: record.details } : {}),
    vendor: firstPackage?.ecosystem ?? null,
    product: firstPackage?.name ?? null,
    publishedAt: record.published ?? null,
    updatedAt: record.modified,
    remediationAvailable: fixed,
    retrievedAt,
    provenance: [{
      sourceName: 'OSV',
      sourceUrl: `https://osv.dev/vulnerability/${encodeURIComponent(record.id)}`,
      sourceRecordId: record.id,
      retrievedAt,
      updatedAt: record.modified,
      synthetic: false,
    }],
  }];
}

export class OsvAdapter implements ThreatAdapter {
  public readonly source = 'OSV' as const;

  public async fetch(query: ThreatQuery, client: BoundedJsonClient): Promise<AdapterResult> {
    const ids = [...new Set(query.cveIds ?? [])].slice(0, 25);
    const records: NormalizedIntelligence[] = [];
    let mode: AdapterResult['mode'] = 'LIVE';
    let retrievedAt = new Date(0).toISOString();
    let expiresAt = new Date(0).toISOString();
    for (const id of ids) {
      const response = await client.request({
        source: this.source,
        cacheKey: `OSV:${id}`,
        url: new URL(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`),
        ttlMs: 12 * 60 * 60 * 1_000,
      });
      records.push(...parseOsv(response.payload, response.retrievedAt));
      mode = response.mode === 'STALE_CACHE' ? 'STALE_CACHE' : response.mode === 'CACHE' && mode === 'LIVE' ? 'CACHE' : mode;
      retrievedAt = response.retrievedAt;
      expiresAt = response.expiresAt;
    }
    return { source: this.source, records, mode, retrievedAt, expiresAt };
  }
}
