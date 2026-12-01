import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { controlSchema, cveIdSchema, remediationSchema, remediationStatusSchema } from '../domain.js';
import type { Repository } from '../db/repository.js';
import { parseInput, validateOutput } from '../utils/validation.js';
import { actorFromRequest, paginationSchema } from './common.js';
import { paginatedRemediationsSchema } from './output-schemas.js';

const remediationQuerySchema = paginationSchema.extend({
  vulnerabilityId: cveIdSchema.optional(),
  status: remediationStatusSchema.optional(),
});
const createRemediationSchema = z.object({
  vulnerabilityId: cveIdSchema,
  assetId: z.string().uuid().nullable().optional(),
  owner: z.string().trim().min(1).max(160),
  dueDate: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(8_000).default(''),
  status: z.enum(['OPEN', 'IN_PROGRESS']).default('OPEN'),
  controls: z.array(controlSchema).max(30).default([]),
}).strict();
const updateRemediationSchema = z.object({
  id: z.string().uuid(),
  owner: z.string().trim().min(1).max(160).optional(),
  dueDate: z.string().datetime({ offset: true }).optional(),
  notes: z.string().trim().max(8_000).optional(),
  status: remediationStatusSchema.optional(),
  controls: z.array(controlSchema).max(30).optional(),
  verificationEvidence: z.string().trim().min(1).max(8_000).nullable().optional(),
}).strict().refine(
  (value) => Object.keys(value).some((key) => key !== 'id'),
  { message: 'Provide at least one remediation change' },
);

export async function registerRemediationRoutes(app: FastifyInstance, repository: Repository): Promise<void> {
  app.get('/api/remediations', {
    schema: { tags: ['remediations'], summary: 'List remediation workflow tasks' },
  }, async (request) => {
    const query = parseInput(remediationQuerySchema, request.query);
    return validateOutput(paginatedRemediationsSchema, repository.listRemediations(query));
  });

  app.post('/api/remediations', {
    schema: { tags: ['remediations'], summary: 'Create and audit a remediation task' },
  }, async (request, reply) => {
    const body = parseInput(createRemediationSchema, request.body);
    const value = repository.createRemediation(body, actorFromRequest(request));
    return reply.code(201).send(validateOutput(remediationSchema, value));
  });

  app.patch('/api/remediations', {
    schema: { tags: ['remediations'], summary: 'Transition or update a remediation task' },
  }, async (request) => {
    const body = parseInput(updateRemediationSchema, request.body);
    return validateOutput(remediationSchema, repository.updateRemediation(body, actorFromRequest(request)));
  });
}
