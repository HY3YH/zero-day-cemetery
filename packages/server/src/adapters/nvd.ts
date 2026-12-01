import { z } from 'zod';
import { cveIdSchema, severityForCvss } from '../domain.js';
import type { AdapterResult, BoundedJsonClient, NormalizedIntelligence, ThreatAdapter, ThreatQuery } from './types.js';

const descriptionSchema = z.object({ lang: z.string(), value: z.string().max(20_000) }).passthrough();
const cvssMetricSchema = z.object({
  cvssData: z.object({
    baseScore: z.number().min(0).max(10),
    baseSeverity: z.string().optional(),
  }).passthrough(),
}).passthrough();
const cpeMatchSchema = z.object({ criteria: z.string().max(2_048) }).passthrough();
const configurationSchema = z.object({
  nodes: z.array(z.object({ cpeMatch: z.array(cpeMatchSchema).optional() }).passthrough()).optional(),
}).passthrough();
const nvdCveSchema = z.object({
  id: cveIdSchema,
  sourceIdentifier: z.string().optional(),
  published: z.string().datetime({ offset: true }).optional(),
  lastModified: z.string().datetime({ offset: true }).optional(),
  descriptions: z.array(descriptionSchema).max(100),
  metrics: z.record(z.string(), z.array(cvssMetricSchema).max(20)).optional(),
  configurations: z.array(configurationSchema).max(100).optional(),
}).passthrough();
export const nvdEnvelopeSchema = z.object({
  vulnerabilities: z.array(z.object({ cve: nvdCveSchema }).passthrough()).max(2_000),
}).passthrough();

function firstCpe(cve: z.infer<typeof nvdCveSchema>): { vendor: string | null; product: string | null } {
  for (const configuration of cve.configurations ?? []) {
    for (const node of configuration.nodes ?? []) {
      for (const match of node.cpeMatch ?? []) {
        const parts = match.criteria.split(':');
        if (parts.length >= 6) {
          return {
            vendor: decodeURIComponent(parts[3] ?? '').replaceAll('\\_', '_') || null,
            product: decodeURIComponent(parts[4] ?? '').replaceAll('\\_', '_') || null,
          };
        }
      }
    }
  }
  return { vendor: null, product: null };
}

export function parseNvd(payload: unknown, retrievedAt: string): NormalizedIntelligence[] {
  const envelope = nvdEnvelopeSchema.parse(payload);
  return envelope.vulnerabilities.map(({ cve }) => {
    const description = cve.descriptions.find((item) => item.lang.toLowerCase() === 'en')?.value
      ?? cve.descriptions[0]?.value
      ?? `NVD record ${cve.id}`;
    const preferredKeys = ['cvssMetricV31', 'cvssMetricV30', 'cvssMetricV2'];
    let cvss: number | null = null;
    for (const key of preferredKeys) {
      const score = cve.metrics?.[key]?.[0]?.cvssData.baseScore;
      if (score !== undefined) {
        cvss = score;
        break;
      }
    }
    const cpe = firstCpe(cve);
    return {
      id: cve.id,
      summary: description.slice(0, 2_000),
      description,
      vendor: cpe.vendor,
      product: cpe.product,
      publishedAt: cve.published ?? null,
      updatedAt: cve.lastModified ?? null,
      cvss,
      severity: severityForCvss(cvss),
      retrievedAt,
      provenance: [{
        sourceName: 'NVD',
        sourceUrl: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve.id)}`,
        sourceRecordId: cve.id,
        retrievedAt,
        ...(cve.lastModified ? { updatedAt: cve.lastModified } : {}),
        synthetic: false,
      }],
    };
  });
}

export class NvdAdapter implements ThreatAdapter {
  public readonly source = 'NVD' as const;

  public constructor(private readonly apiKey?: string) {}

  public async fetch(query: ThreatQuery, client: BoundedJsonClient): Promise<AdapterResult> {
    const ids = [...new Set(query.cveIds ?? [])].slice(0, 25);
    const targets = ids.length > 0 ? ids : [undefined];
    const records: NormalizedIntelligence[] = [];
    let mode: AdapterResult['mode'] = 'LIVE';
    let retrievedAt = new Date(0).toISOString();
    let expiresAt = new Date(0).toISOString();
    for (const id of targets) {
      const url = new URL('https://services.nvd.nist.gov/rest/json/cves/2.0');
      if (id) url.searchParams.set('cveId', id);
      else url.searchParams.set('resultsPerPage', String(Math.min(query.limit ?? 100, 500)));
      const response = await client.request({
        source: this.source,
        cacheKey: `NVD:${id ?? `latest:${query.limit ?? 100}`}`,
        url,
        headers: this.apiKey ? { apiKey: this.apiKey } : {},
        ttlMs: 6 * 60 * 60 * 1_000,
      });
      records.push(...parseNvd(response.payload, response.retrievedAt));
      mode = response.mode === 'STALE_CACHE' ? 'STALE_CACHE' : response.mode === 'CACHE' && mode === 'LIVE' ? 'CACHE' : mode;
      retrievedAt = response.retrievedAt;
      expiresAt = response.expiresAt;
    }
    return { source: this.source, records, mode, retrievedAt, expiresAt };
  }
}
