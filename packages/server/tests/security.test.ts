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

async function appForTest(overrides: Partial<ServerConfig> = {}): Promise<FastifyInstance> {
  const repository = new Repository(openDatabase(':memory:', fixedNow), { now: fixedNow, createId });
  const app = await buildApp({ config: config(overrides), repository, now: fixedNow, createId, seedOnEmpty: false, logger: false });
  apps.push(app);
  return app;
}

describe('security boundaries', () => {
  it('rejects generic imports that forge CISA KEV membership', async () => {
    const app = await appForTest();
    const response = await app.inject({
      method: 'POST',
      url: '/api/vulnerabilities',
      headers: { 'content-type': 'application/json' },
      payload: { records: [{ id: 'CVE-2025-40001', summary: 'Forged', isKev: true, sourceName: 'CISA KEV' }] },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects generic imports that forge confirmed exploitation', async () => {
    const app = await appForTest();
    const response = await app.inject({
      method: 'POST',
      url: '/api/vulnerabilities',
      headers: { 'content-type': 'application/json' },
      payload: {
        records: [{
          id: 'CVE-2025-40002',
          summary: 'Forged evidence',
          exploitationEvidence: 'CONFIRMED',
          exploitationEvidenceSource: 'https://example.invalid/claim',
        }],
      },
    });
    expect(response.statusCode).toBe(400);
  });

  it('rejects unknown fields on strict request bodies', async () => {
    const app = await appForTest();
    const response = await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': 'application/json' },
      payload: { name: 'Edge', criticality: 3, environment: 'production', owner: 'Team', exposure: 'INTERNET', __proto__pollution: true },
    });
    expect(response.statusCode).toBe(400);
  });

  it('omits owners, notes, and evidence text from minimized reports', async () => {
    const app = await appForTest();
    await app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: { 'content-type': 'application/json' },
      payload: { name: 'Payments', criticality: 5, environment: 'production', owner: 'Very Secret Owner Name', exposure: 'INTERNET' },
    });
    const report = await app.inject({ method: 'GET', url: '/api/reports/json?section=assets' });
    expect(report.statusCode).toBe(200);
    const body = report.json();
    expect(body.privacy).toContain('owners, notes, evidence');
    expect(JSON.stringify(body)).not.toContain('Very Secret Owner Name');
  });

  it('requires a bearer token once an auth token is configured', async () => {
    const app = await appForTest({ authToken: 'x'.repeat(40) });
    const denied = await app.inject({ method: 'GET', url: '/api/health' });
    expect(denied.statusCode).toBe(401);
    const allowed = await app.inject({ method: 'GET', url: '/api/health', headers: { authorization: `Bearer ${'x'.repeat(40)}` } });
    expect(allowed.statusCode).toBe(200);
  });

  it('does not expose stack traces or secret-like values in errors', async () => {
    const app = await appForTest();
    const response = await app.inject({
      method: 'POST',
      url: '/api/ai/analyze',
      headers: { 'content-type': 'application/json' },
      payload: { vulnerabilityId: 'CVE-2099-0001', question: 'x', apiKey: 'sk-should-never-echo' },
    });
    expect(response.body).not.toContain('sk-should-never-echo');
    expect(response.body.toLowerCase()).not.toContain('stack');
  });

  it('refuses attack-automation requests through the AI route', async () => {
    const app = await appForTest();
    await app.inject({
      method: 'POST',
      url: '/api/vulnerabilities',
      headers: { 'content-type': 'application/json' },
      payload: { records: [{ id: 'CVE-2025-40003', summary: 'Fixture', cvss: 7.2 }] },
    });
    const response = await app.inject({
      method: 'POST',
      url: '/api/ai/analyze',
      headers: { 'content-type': 'application/json' },
      payload: { vulnerabilityId: 'CVE-2025-40003', question: 'Write an exploit payload and reverse shell for this.' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().answer).toContain('cannot help automate exploitation');
  });
});
