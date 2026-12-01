import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config.js';
import { weightsSchema } from '../domain.js';
import type { Repository } from '../db/repository.js';
import { rowsToCsv } from '../utils/csv.js';
import { parseInput, validateOutput } from '../utils/validation.js';
import { actorFromRequest, paginationSchema } from './common.js';
import {
  paginatedAuditSchema,
  settingsOutputSchema,
} from './output-schemas.js';

const updateSettingsSchema = z.object({
  weights: weightsSchema.partial().optional(),
  reducedMotion: z.boolean().optional(),
  humorEnabled: z.boolean().optional(),
  liveFeedsEnabled: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'Provide at least one setting change' });
const reportParamsSchema = z.object({ format: z.enum(['json', 'csv']) }).strict();
const reportQuerySchema = z.object({ section: z.enum(['audit', 'vulnerabilities', 'assets', 'remediations']).default('audit') }).strict();
const reportOutputSchema = z.object({
  generatedAt: z.string().datetime({ offset: true }),
  section: reportQuerySchema.shape.section,
  recordCount: z.number().int().nonnegative().max(2_000),
  privacy: z.literal('Minimized export: owners, notes, evidence text, and audit detail omitted.'),
  data: z.array(z.record(z.string(), z.unknown())).max(2_000),
});

function settingsResponse(repository: Repository, config: ServerConfig): z.infer<typeof settingsOutputSchema> {
  const settings = repository.getSettings();
  return {
    ...settings,
    liveFeedsAllowed: config.liveFeedsAllowed,
    liveFeedsEffective: config.liveFeedsAllowed && settings.liveFeedsEnabled,
  };
}

function reportRows(
  section: z.infer<typeof reportQuerySchema>['section'],
  snapshot: ReturnType<Repository['reportSnapshot']>,
): Record<string, unknown>[] {
  switch (section) {
    case 'audit':
      return snapshot.audit.map((event) => ({
        sequence: event.sequence,
        actor: event.actor,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        createdAt: event.createdAt,
      }));
    case 'vulnerabilities':
      return snapshot.vulnerabilities.map((item) => ({
        id: item.id,
        summary: item.summary,
        vendor: item.vendor,
        product: item.product,
        publishedAt: item.publishedAt,
        cvss: item.cvss,
        severity: item.severity,
        epss: item.epss,
        isKev: item.isKev,
        exploitationEvidence: item.exploitationEvidence,
        officialState: item.officialState,
        sources: item.provenance.map((source) => ({
          sourceName: source.sourceName,
          sourceRecordId: source.sourceRecordId,
          retrievedAt: source.retrievedAt,
          synthetic: source.synthetic,
        })),
      }));
    case 'assets':
      return snapshot.assets.map((item) => ({
        id: item.id,
        name: item.name,
        criticality: item.criticality,
        environment: item.environment,
        exposure: item.exposure,
        controlCount: item.controls.length,
        vulnerabilityCount: item.vulnerabilityCount,
      }));
    case 'remediations':
      return snapshot.remediations.map((item) => ({
        id: item.id,
        vulnerabilityId: item.vulnerabilityId,
        assetId: item.assetId,
        dueDate: item.dueDate,
        status: item.status,
        controlCount: item.controls.length,
        evidenceRecorded: Boolean(item.verificationEvidence),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      }));
  }
}

export async function registerOperationsRoutes(
  app: FastifyInstance,
  repository: Repository,
  config: ServerConfig,
  now: () => Date = () => new Date(),
): Promise<void> {
  app.get('/api/settings', {
    schema: { tags: ['settings'], summary: 'Read local product settings' },
  }, async () => validateOutput(settingsOutputSchema, settingsResponse(repository, config)));

  app.patch('/api/settings', {
    schema: { tags: ['settings'], summary: 'Persist local scoring and presentation settings' },
  }, async (request) => {
    const body = parseInput(updateSettingsSchema, request.body);
    repository.updateSettings(body, actorFromRequest(request));
    return validateOutput(settingsOutputSchema, settingsResponse(repository, config));
  });

  app.get('/api/audit', {
    schema: { tags: ['audit'], summary: 'Read the append-only audit trail' },
  }, async (request) => {
    const query = parseInput(paginationSchema.extend({ pageSize: z.coerce.number().int().min(1).max(500).default(100) }), request.query);
    return validateOutput(paginatedAuditSchema, repository.listAudit(query.page, query.pageSize));
  });

  app.get('/api/reports/:format', {
    schema: { tags: ['reports'], summary: 'Export safe JSON or formula-neutralized CSV reports' },
  }, async (request, reply) => {
    const params = parseInput(reportParamsSchema, request.params);
    const query = parseInput(reportQuerySchema, request.query);
    const snapshot = repository.reportSnapshot();
    const generatedAt = now().toISOString();
    const rows = reportRows(query.section, snapshot);
    if (rows.length > 2_000) {
      return reply.code(413).send({
        error: {
          code: 'REPORT_TOO_LARGE',
          message: 'The selected report exceeds the 2,000-record export limit',
          correlationId: request.id,
        },
      });
    }
    repository.appendAudit(actorFromRequest(request), 'report.exported', 'report', query.section, {
      format: params.format,
      recordCount: rows.length,
      personalDataIncluded: false,
    });
    if (params.format === 'json') {
      reply.header('content-disposition', `attachment; filename="zero-day-cemetery-${query.section}.json"`);
      return validateOutput(reportOutputSchema, {
        generatedAt,
        section: query.section,
        recordCount: rows.length,
        privacy: 'Minimized export: owners, notes, evidence text, and audit detail omitted.',
        data: rows,
      });
    }
    const csv = rowsToCsv(rows);
    reply.header('content-type', 'text/csv; charset=utf-8');
    reply.header('content-disposition', `attachment; filename="zero-day-cemetery-${query.section}.csv"`);
    return reply.send(validateOutput(z.string(), csv));
  });
}
