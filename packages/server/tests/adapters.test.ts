import { describe, expect, it } from 'vitest';
import { parseCisaKev } from '../src/adapters/cisa-kev.js';
import { parseEpss } from '../src/adapters/epss.js';
import { parseNvd } from '../src/adapters/nvd.js';
import { parseOsv } from '../src/adapters/osv.js';

const retrievedAt = '2026-01-02T03:04:05.000Z';

describe('threat source parsers', () => {
  it('normalizes NVD without inferring exploitation', () => {
    const records = parseNvd({
      vulnerabilities: [{
        cve: {
          id: 'CVE-2025-12345',
          published: '2025-01-01T00:00:00.000Z',
          lastModified: '2025-01-02T00:00:00.000Z',
          descriptions: [{ lang: 'en', value: 'A defensive fixture.' }],
          metrics: { cvssMetricV31: [{ cvssData: { baseScore: 9.8, baseSeverity: 'CRITICAL' } }] },
          configurations: [{ nodes: [{ cpeMatch: [{ criteria: 'cpe:2.3:a:acme:widget:*:*:*:*:*:*:*:*' }] }] }],
        },
      }],
    }, retrievedAt);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: 'CVE-2025-12345', cvss: 9.8, severity: 'CRITICAL' });
    expect(records[0]?.isKev).toBeUndefined();
    expect(records[0]?.exploitationEvidence).toBeUndefined();
  });

  it('uses CISA KEV as explicit confirmed evidence', () => {
    const [record] = parseCisaKev({
      catalogVersion: '1',
      vulnerabilities: [{
        cveID: 'CVE-2024-9999',
        vendorProject: 'Acme',
        product: 'Widget',
        vulnerabilityName: 'Fixture issue',
        dateAdded: '2025-01-03',
        shortDescription: 'Fixture only.',
        requiredAction: 'Apply vendor update.',
        dueDate: '2025-01-20',
      }],
    }, retrievedAt);
    expect(record).toMatchObject({ isKev: true, exploitationEvidence: 'CONFIRMED' });
  });

  it('parses FIRST probabilities from strings', () => {
    const [record] = parseEpss({ data: [{ cve: 'CVE-2023-1234', epss: '0.25', percentile: '0.92', date: '2026-01-01' }] }, retrievedAt);
    expect(record).toMatchObject({ epss: 0.25, epssPercentile: 0.92 });
  });

  it('maps OSV aliases and fixed versions without claiming exploitation', () => {
    const [record] = parseOsv({
      id: 'GHSA-abcd-1234-5678',
      aliases: ['CVE-2022-4321'],
      summary: 'Fixture advisory',
      details: 'Fixture details',
      modified: '2026-01-01T00:00:00.000Z',
      affected: [{
        package: { ecosystem: 'npm', name: 'fixture-package' },
        ranges: [{ events: [{ introduced: '0' }, { fixed: '2.0.0' }] }],
      }],
    }, retrievedAt);
    expect(record).toMatchObject({ id: 'CVE-2022-4321', remediationAvailable: true });
    expect(record?.exploitationEvidence).toBeUndefined();
  });

  it('rejects malformed source payloads', () => {
    expect(() => parseEpss({ data: [{ cve: 'not-a-cve', epss: 7, percentile: 0 }] }, retrievedAt)).toThrow();
    expect(() => parseNvd({ vulnerabilities: 'wrong' }, retrievedAt)).toThrow();
  });
});
