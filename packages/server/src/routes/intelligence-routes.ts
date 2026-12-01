import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { threatSources } from '../adapters/types.js';
import type { IntelligenceService } from '../services/intelligence-service.js';
import { parseInput, validateOutput } from '../utils/validation.js';
import { sourceHealthSchema } from './output-schemas.js';

const sourceSchema = z.enum(threatSources);
const refreshBodySchema = z.object({ sources: z.array(sourceSchema).min(1).max(threatSources.length).optional() }).strict().default({});
const outcomeSchema = z.object({
  source: sourceSchema,
  status: z.enum(['FRESH', 'CACHED', 'STALE', 'ERROR', 'DISABLED']),
  recordsReceived: z.number().int().nonnegative(),
  recordsMerged: z.number().int().nonnegative(),
  retrievedAt: z.string().nullable(),
  error: z.string().nullable(),
});
const refreshResponseSchema = z.object({ liveFeedsEnabled: z.boolean(), outcomes: z.array(outcomeSchema) });
const statusResponseSchema = z.object({
  liveFeedsAllowed: z.boolean(),
  liveFeedsEnabled: z.boolean(),
  sources: z.array(sourceHealthSchema),
});

export async function registerIntelligenceRoutes(app: FastifyInstance, service: IntelligenceService): Promise<void> {
  app.get('/api/intelligence/status', {
    schema: { tags: ['intelligence'], summary: 'Show feed configuration and source freshness' },
  }, async () => validateOutput(statusResponseSchema, service.status()));

  app.post('/api/intelligence/refresh', {
    schema: { tags: ['intelligence'], summary: 'Refresh explicitly enabled authoritative feeds' },
    config: { rateLimit: { max: 4, timeWindow: '10 minutes' } },
  }, async (request) => {
    const body = parseInput(refreshBodySchema, request.body ?? {});
    return validateOutput(refreshResponseSchema, await service.refresh(body.sources));
  });
}
