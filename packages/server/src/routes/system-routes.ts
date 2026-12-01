import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config.js';
import type { Repository } from '../db/repository.js';
import { validateOutput } from '../utils/validation.js';
import { dashboardSchema, healthSchema } from './output-schemas.js';

export interface SystemRouteOptions {
  repository: Repository;
  config: ServerConfig;
  now?: () => Date;
}

export async function registerSystemRoutes(app: FastifyInstance, options: SystemRouteOptions): Promise<void> {
  const now = options.now ?? (() => new Date());
  app.get('/api/health', {
    schema: { tags: ['system'], summary: 'Health and offline-mode status' },
  }, async () => {
    options.repository.ping();
    const settings = options.repository.getSettings();
    const liveFeedsEnabled = options.config.liveFeedsAllowed && settings.liveFeedsEnabled;
    const syntheticRecords = options.repository.database
      .prepare("SELECT COUNT(*) AS count FROM vulnerabilities WHERE provenance_json LIKE '%\"synthetic\":true%'")
      .get() as { count: number };
    return validateOutput(healthSchema, {
      status: 'ok',
      database: 'available',
      mode: liveFeedsEnabled ? 'LIVE_FEEDS_ENABLED' : 'OFFLINE',
      liveFeedsAllowed: options.config.liveFeedsAllowed,
      liveFeedsEnabled,
      syntheticRecords: syntheticRecords.count,
      time: now().toISOString(),
    });
  });

  app.get('/api/dashboard', {
    schema: { tags: ['system'], summary: 'Operational counts, freshness, and remediation outcomes' },
  }, async () => validateOutput(dashboardSchema, options.repository.dashboard()));
}
