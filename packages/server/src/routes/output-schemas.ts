import { z } from 'zod';
import {
  assetInventorySchema,
  assetSchema,
  officialStateSchema,
  priorityResultSchema,
  remediationSchema,
  severitySchema,
  vulnerabilitySchema,
  weightsSchema,
} from '../domain.js';

export const sourceHealthSchema = z.object({
  source: z.string(),
  status: z.enum(['NEVER', 'FRESH', 'CACHED', 'STALE', 'ERROR', 'DISABLED']),
  lastAttemptAt: z.string().nullable(),
  lastSuccessAt: z.string().nullable(),
  recordCount: z.number().int().nonnegative(),
  cachedUntil: z.string().nullable(),
  errorMessage: z.string().nullable(),
});

export const settingsOutputSchema = z.object({
  weights: weightsSchema,
  reducedMotion: z.boolean(),
  humorEnabled: z.boolean(),
  liveFeedsEnabled: z.boolean(),
  liveFeedsAllowed: z.boolean(),
  liveFeedsEffective: z.boolean(),
  updatedAt: z.string().datetime({ offset: true }),
});

export const auditEventSchema = z.object({
  sequence: z.number().int().positive(),
  id: z.string().uuid(),
  actor: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  detail: z.unknown(),
  createdAt: z.string().datetime({ offset: true }),
});

export const assignmentSchema = z.object({
  vulnerabilityId: z.string(),
  assetId: z.string().uuid(),
  relationship: z.enum(['AFFECTED', 'POTENTIALLY_AFFECTED', 'REMEDIATED']),
  assignedAt: z.string().datetime({ offset: true }),
  asset: assetSchema,
});

export const vulnerabilityDetailSchema = z.object({
  vulnerability: vulnerabilitySchema,
  affectedAssets: z.array(assignmentSchema),
  relationships: z.array(z.object({ assetId: z.string().uuid(), relationship: z.string() })),
  priority: priorityResultSchema,
  remediations: z.array(remediationSchema),
});

export const dashboardSchema = z.object({
  vulnerabilities: z.number().int().nonnegative(),
  assets: z.number().int().nonnegative(),
  openRemediations: z.number().int().nonnegative(),
  overdueRemediations: z.number().int().nonnegative(),
  remediated: z.number().int().nonnegative(),
  knownExploited: z.number().int().nonnegative(),
  bySeverity: z.record(z.string(), z.number().int().nonnegative()),
  byState: z.record(z.string(), z.number().int().nonnegative()),
  sourceFreshness: z.array(sourceHealthSchema),
  remediationOutcomes: z.object({ verified: z.number().int().nonnegative(), failed: z.number().int().nonnegative() }),
});

export const reportSnapshotSchema = z.object({
  generatedAt: z.string().datetime({ offset: true }),
  vulnerabilities: z.array(vulnerabilitySchema),
  assets: z.array(assetSchema),
  remediations: z.array(remediationSchema),
  audit: z.array(auditEventSchema),
});

export const paginatedVulnerabilitiesSchema = z.object({
  items: z.array(vulnerabilitySchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});
export const paginatedVulnerabilityDetailsSchema = paginatedVulnerabilitiesSchema.extend({
  items: z.array(vulnerabilityDetailSchema),
});
export const paginatedAssetsSchema = paginatedVulnerabilitiesSchema.extend({ items: z.array(assetInventorySchema) });
export const paginatedRemediationsSchema = paginatedVulnerabilitiesSchema.extend({ items: z.array(remediationSchema) });
export const paginatedAuditSchema = paginatedVulnerabilitiesSchema.extend({ items: z.array(auditEventSchema) });

export const importResponseSchema = z.object({
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  assignments: z.number().int().nonnegative(),
  items: z.array(vulnerabilitySchema),
});

export const healthSchema = z.object({
  status: z.literal('ok'),
  database: z.literal('available'),
  mode: z.enum(['OFFLINE', 'LIVE_FEEDS_ENABLED']),
  liveFeedsAllowed: z.boolean(),
  liveFeedsEnabled: z.boolean(),
  syntheticRecords: z.number().int().nonnegative(),
  time: z.string().datetime({ offset: true }),
});

export const _schemaReferences = { severitySchema, officialStateSchema };
