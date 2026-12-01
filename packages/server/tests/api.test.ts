import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { ServerConfig } from '../src/config.js';
import { openDatabase } from '../src/db/database.js';
import { Repository } from '../src/db/repository.js';

const fixedNow = () => new Date('2026-01-02T03:04:05.000Z');
let idCounter = 0;
const createId = () => `00000000-0000-4000-8000-${(++idCounter).toString().padStart(12, '0')}`;

function config(overrides: Partial<ServerConfig> = {}): ServerConfig {
  return {
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 8787,
    databasePath: ':memory:',
    corsOrigins: ['http://localhost:5173'],
    liveFeedsAllowed: false,
    aiProvider: 'none',
    aiModel: 'fixture-model',
    logLevel: 'silent',
    bodyLimitBytes: 65_536,
    externalTimeoutMs: 500,
    externalResponseLimitBytes: 65_536,
    ...overrides,
  };
}

const apps: FastifyInstance[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map(async (app) => app.close()));
});

async function appForTest(overrides: Partial<ServerConfig> = {}, fetchImplementation?: typeof fetch): Promise<FastifyInstance> {
  const repository = new Repository(openDatabase(':memory:', fixedNow), { now: fixedNow, createId });
  const app = await buildApp({
    config: config(overrides),
    repository,
    now: fixedNow,
    createId,
    seedOnEmpty: false,
    logger: false,
    ...(fetchImplementation ? { fetchImplementation } : {}),
  });
  apps.push(app);
  return app;
}

describe('Fastify API', () => {
  it('supports local workflows while feeds default off', async () => {
    const app = await appForTest();
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ mode: 'OFFLINE', liveFeedsEnabled: false });

    const imported = await app.inject({
      method: 'POST',
      url: '/api/vulnerabilities',
      headers: { 'content-type': 'application/json', 'x-actor': '=analyst' },
      payload: {
        records: [{
          id: 'cve-2025-12345',
          summary: 'Local fixture',
          cvss: 9.1,
          epss: 0.42,
          sourceName: 'local-import',
        }],
      },
    });
    expect(imported.statusCode).toBe(201);
    expect(imported.json()).toMatchObject({ created: 1, updated: 0 });

    const detail = await app.inject({ method: 'GET', url: '/api/vulnerabilities/CVE-2025-12345' });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().priority.label).toBe('Internal priority — not CVSS or EPSS');

    const refresh = await app.inject({
      method: 'POST',
      url: '/api/intelligence/refresh',
      headers: { 'content-type': 'application/json' },
      payload: { sources: ['CISA_KEV'] },
    });
    expect(refresh.statusCode).toBe(200);
    expect(refresh.json()).toMatchObject({
      liveFeedsEnabled: false,
      outcomes: [{ source: 'CISA_KEV', status: 'DISABLED' }],
    });

    const report = await app.inject({ method: 'GET', url: '/api/reports/csv?section=audit' });
    expect(report.statusCode).toBe(200);
    expect(report.headers['content-type']).toContain('text/csv');
    expect(report.body).toContain("'=analyst");
  });

  it('contains live-feed failure as source health instead of failing the API', async () => {
    const failingFetch = (async () => { throw new TypeError('network unavailable'); }) as typeof fetch;
    const app = await appForTest({ liveFeedsAllowed: true }, failingFetch);
    const enabled = await app.inject({
      method: 'PATCH',
      url: '/api/settings',
      headers: { 'content-type': 'application/json' },
      payload: { liveFeedsEnabled: true },
    });
    expect(enabled.statusCode).toBe(200);

    const refresh = await app.inject({
      method: 'POST',
      url: '/api/intelligence/refresh',
      headers: { 'content-type': 'application/json' },
      payload: { sources: ['CISA_KEV'] },
    });
    expect(refresh.statusCode).toBe(200);
    expect(refresh.json().outcomes[0]).toMatchObject({ source: 'CISA_KEV', status: 'ERROR' });

    const status = await app.inject({ method: 'GET', url: '/api/intelligence/status' });
    expect(status.statusCode).toBe(200);
    expect(status.json().sources).toContainEqual(expect.objectContaining({ source: 'CISA_KEV', status: 'ERROR' }));
  });

  it('returns bounded correlated validation errors', async () => {
    const app = await appForTest();
    const response = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': 'application/json' },
      payload: { name: '', criticality: 99 },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(response.json().error.correlationId).toBe(response.headers['x-correlation-id']);
    expect(response.body).not.toContain('stack');
  });

  it('lists each asset with the sorted CVE IDs linked to it', async () => {
    const app = await appForTest();
    const created = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': 'application/json' },
      payload: { name: 'Fixture portal', criticality: 4, environment: 'production', owner: 'Fixture team', exposure: 'INTERNET' },
    });
    expect(created.statusCode).toBe(201);
    const assetId = created.json().id as string;

    const imported = await app.inject({
      method: 'POST',
      url: '/api/vulnerabilities',
      headers: { 'content-type': 'application/json' },
      payload: {
        records: [
          { id: 'CVE-2025-20002', summary: 'Second fixture', affectedAssetIds: [assetId] },
          { id: 'CVE-2025-20001', summary: 'First fixture', affectedAssetIds: [assetId] },
        ],
      },
    });
    expect(imported.statusCode).toBe(201);

    const assets = await app.inject({ method: 'GET', url: '/api/assets' });
    expect(assets.statusCode).toBe(200);
    expect(assets.json().items).toEqual([
      expect.objectContaining({
        id: assetId,
        vulnerabilityCount: 2,
        vulnerabilityIds: ['CVE-2025-20001', 'CVE-2025-20002'],
      }),
    ]);
  });

  it('requires new evidence to close a task after a failed verification', async () => {
    const app = await appForTest();
    const headers = { 'content-type': 'application/json' };
    const imported = await app.inject({
      method: 'POST',
      url: '/api/vulnerabilities',
      headers,
      payload: { records: [{ id: 'CVE-2099-30001', summary: 'Synthetic fixture', sourceName: 'synthetic-seed' }] },
    });
    expect(imported.statusCode).toBe(201);
    const created = await app.inject({
      method: 'POST',
      url: '/api/remediations',
      headers,
      payload: { vulnerabilityId: 'CVE-2099-30001', owner: 'Fixture team', dueDate: '2026-12-24T00:00:00.000Z', status: 'IN_PROGRESS' },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().id as string;
    const patch = (body: Record<string, unknown>) => app.inject({ method: 'PATCH', url: '/api/remediations', headers, payload: { id, ...body } });
    const failure = 'Synthetic regression check failed on staging.';

    expect((await patch({ status: 'VERIFYING' })).statusCode).toBe(200);
    expect((await patch({ status: 'FAILED', verificationEvidence: failure })).statusCode).toBe(200);
    expect((await patch({ status: 'IN_PROGRESS' })).statusCode).toBe(200);
    expect((await patch({ status: 'VERIFYING' })).statusCode).toBe(200);

    // The failure text is still stored on the task; it must not close it.
    const inherited = await patch({ status: 'VERIFIED' });
    expect(inherited.statusCode).toBe(400);
    expect(inherited.json().error.code).toBe('VALIDATION_ERROR');
    expect((await patch({ status: 'VERIFIED', verificationEvidence: failure })).statusCode).toBe(400);

    const closed = await patch({ status: 'VERIFIED', verificationEvidence: 'Synthetic package inventory shows the fixed build.' });
    expect(closed.statusCode).toBe(200);
    const detail = await app.inject({ method: 'GET', url: '/api/vulnerabilities/CVE-2099-30001' });
    expect(detail.json().vulnerability.officialState).toBe('REMEDIATED');
  });
});
