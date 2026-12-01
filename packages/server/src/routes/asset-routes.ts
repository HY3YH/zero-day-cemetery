import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assetSchema, controlSchema, exposureSchema } from '../domain.js';
import type { Repository } from '../db/repository.js';
import { parseInput, validateOutput } from '../utils/validation.js';
import { actorFromRequest, paginationSchema } from './common.js';
import { paginatedAssetsSchema } from './output-schemas.js';

const createAssetSchema = z.object({
  name: z.string().trim().min(1).max(160),
  criticality: z.number().int().min(1).max(5),
  environment: z.string().trim().min(1).max(80),
  owner: z.string().trim().min(1).max(160),
  exposure: exposureSchema,
  controls: z.array(controlSchema).max(30).default([]),
}).strict();

export async function registerAssetRoutes(app: FastifyInstance, repository: Repository): Promise<void> {
  app.get('/api/assets', {
    schema: { tags: ['assets'], summary: 'List local assets' },
  }, async (request) => {
    const query = parseInput(paginationSchema, request.query);
    return validateOutput(paginatedAssetsSchema, repository.listAssets(query.page, query.pageSize));
  });

  app.post('/api/assets', {
    schema: { tags: ['assets'], summary: 'Create a local asset' },
  }, async (request, reply) => {
    const body = parseInput(createAssetSchema, request.body);
    const created = repository.createAsset(body, actorFromRequest(request));
    return reply.code(201).send(validateOutput(assetSchema, created));
  });
}
