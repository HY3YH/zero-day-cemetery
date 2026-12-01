import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiAnalysisRequestSchema, aiAnalysisResponseSchema } from '../ai/types.js';
import type { AiService } from '../ai/service.js';
import {
  calculatePriority,
  controlSchema,
  cveIdSchema,
  priorityInputSchema,
  priorityResultSchema,
  runSimulation,
  simulationResultSchema,
  simulationStrategySchema,
  weightsSchema,
} from '../domain.js';
import type { Repository } from '../db/repository.js';
import { priorityForVulnerability } from '../services/priority-service.js';
import { NotFoundError } from '../utils/errors.js';
import { parseInput, validateOutput } from '../utils/validation.js';

const prioritizeBodySchema = z.object({
  vulnerabilityId: cveIdSchema.optional(),
  input: priorityInputSchema.optional(),
  weights: weightsSchema.partial().optional(),
}).strict().superRefine((value, context) => {
  if (!value.vulnerabilityId && !value.input) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Provide vulnerabilityId or input' });
  }
  if (value.vulnerabilityId && value.input) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Provide only one of vulnerabilityId or input' });
  }
});
const prioritizeOutputSchema = priorityResultSchema.extend({ vulnerabilityId: cveIdSchema.nullable() });

const simulationBodySchema = z.object({
  vulnerabilityId: cveIdSchema.optional(),
  priority: z.number().min(0).max(100).optional(),
  patchDelayDays: z.number().int().min(0).max(365),
  internetExposure: z.boolean().optional(),
  businessCriticality: z.number().int().min(1).max(5).optional(),
  controls: z.array(controlSchema).max(30).optional(),
  // Explicit simulator strategies plus the legacy names; see simulationStrategySchema in domain.ts.
  strategy: simulationStrategySchema,
  affectedSystems: z.array(z.string().trim().min(1).max(160)).max(500).optional(),
}).strict().superRefine((value, context) => {
  if (!value.vulnerabilityId && value.priority === undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['priority'], message: 'Priority is required without vulnerabilityId' });
  }
  if (!value.vulnerabilityId && value.internetExposure === undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['internetExposure'], message: 'Internet exposure is required without vulnerabilityId' });
  }
  if (!value.vulnerabilityId && value.businessCriticality === undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['businessCriticality'], message: 'Business criticality is required without vulnerabilityId' });
  }
});

export async function registerAnalysisRoutes(
  app: FastifyInstance,
  repository: Repository,
  aiService: AiService,
): Promise<void> {
  app.post('/api/prioritize', {
    schema: { tags: ['analysis'], summary: 'Calculate explainable internal priority' },
    config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
  }, async (request) => {
    const body = parseInput(prioritizeBodySchema, request.body);
    if (body.vulnerabilityId) {
      const vulnerability = repository.getVulnerability(body.vulnerabilityId);
      if (!vulnerability) throw new NotFoundError(`Vulnerability ${body.vulnerabilityId} was not found`);
      return validateOutput(prioritizeOutputSchema, {
        ...priorityForVulnerability(repository, vulnerability, body.weights ?? repository.getSettings().weights),
        vulnerabilityId: vulnerability.id,
      });
    }
    return validateOutput(prioritizeOutputSchema, {
      ...calculatePriority(body.input as z.infer<typeof priorityInputSchema>, body.weights ?? repository.getSettings().weights),
      vulnerabilityId: null,
    });
  });

  app.post('/api/simulations', {
    schema: { tags: ['analysis'], summary: 'Run a deterministic defensive exposure simulation' },
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  }, async (request) => {
    const body = parseInput(simulationBodySchema, request.body);
    let priority = body.priority;
    let internetExposure = body.internetExposure;
    let businessCriticality = body.businessCriticality;
    let controls = body.controls ?? [];
    let affectedSystems = body.affectedSystems ?? [];
    if (body.vulnerabilityId) {
      const vulnerability = repository.getVulnerability(body.vulnerabilityId);
      if (!vulnerability) throw new NotFoundError(`Vulnerability ${body.vulnerabilityId} was not found`);
      const assignments = repository.getAssignments(vulnerability.id);
      const assets = assignments.map((assignment) => assignment.asset);
      priority ??= priorityForVulnerability(repository, vulnerability).score;
      internetExposure ??= assets.some((asset) => asset.exposure === 'INTERNET');
      businessCriticality ??= assets.length > 0 ? Math.max(...assets.map((asset) => asset.criticality)) : 1;
      if (body.controls === undefined) controls = assets.flatMap((asset) => asset.controls);
      if (body.affectedSystems === undefined) affectedSystems = assets.map((asset) => asset.name);
    }
    const result = runSimulation({
      ...(body.vulnerabilityId ? { vulnerabilityId: body.vulnerabilityId } : {}),
      priority: priority as number,
      patchDelayDays: body.patchDelayDays,
      internetExposure: internetExposure as boolean,
      businessCriticality: businessCriticality as number,
      controls,
      strategy: body.strategy,
      affectedSystems,
    });
    return validateOutput(simulationResultSchema, result);
  });

  app.post('/api/ai/analyze', {
    schema: { tags: ['ai'], summary: 'Generate grounded defensive guidance with deterministic fallback' },
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  }, async (request) => {
    const body = parseInput(aiAnalysisRequestSchema, request.body);
    return validateOutput(aiAnalysisResponseSchema, await aiService.analyze(body));
  });
}
