import { z } from "zod";

import { CveIdSchema } from "./cve.js";

export const ISO_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
export const IsoDateTimeSchema = z
  .string()
  .max(35)
  .datetime({ offset: true, message: "Expected a valid ISO 8601 date-time with timezone" });
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

export const HttpsUrlSchema = z
  .string()
  .max(2_048)
  .url()
  .refine((value) => value.startsWith("https://"), "Only HTTPS URLs are allowed");

export const BoundedIdentifierSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/, "Identifier contains unsupported characters");

export const OFFICIAL_STATES = [
  "DORMANT",
  "WATCHLIST",
  "CRITICAL",
  "KNOWN_EXPLOITED",
  "REMEDIATION_IN_PROGRESS",
  "REMEDIATED",
  "REOPENED",
] as const;
export const OfficialStateSchema = z.enum(OFFICIAL_STATES);
export type OfficialState = z.infer<typeof OfficialStateSchema>;

export const CVSS_SEVERITIES = ["UNKNOWN", "NONE", "LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const CvssSeveritySchema = z.enum(CVSS_SEVERITIES);
export type CvssSeverity = z.infer<typeof CvssSeveritySchema>;
export const CvssScoreSchema = z.number().finite().min(0).max(10);
export const ProbabilitySchema = z.number().finite().min(0).max(1);

export const EXPLOITATION_EVIDENCE_LEVELS = ["NONE", "SUSPECTED", "CONFIRMED"] as const;
export const ExploitationEvidenceLevelSchema = z.enum(EXPLOITATION_EVIDENCE_LEVELS);
export type ExploitationEvidenceLevel = z.infer<typeof ExploitationEvidenceLevelSchema>;

export const EXPOSURE_LEVELS = ["INTERNAL", "LIMITED", "INTERNET"] as const;
export const ExposureLevelSchema = z.enum(EXPOSURE_LEVELS);
export type ExposureLevel = z.infer<typeof ExposureLevelSchema>;

export const ASSET_ENVIRONMENTS = ["PRODUCTION", "STAGING", "DEVELOPMENT", "TEST", "OTHER"] as const;
export const AssetEnvironmentSchema = z.enum(ASSET_ENVIRONMENTS);
export type AssetEnvironment = z.infer<typeof AssetEnvironmentSchema>;

export const DATA_ORIGINS = ["SYNTHETIC", "LIVE", "CACHED_LIVE", "LOCAL_IMPORT"] as const;
export const DataOriginSchema = z.enum(DATA_ORIGINS);
export type DataOrigin = z.infer<typeof DataOriginSchema>;

export const THREAT_SOURCES = ["NVD", "CISA_KEV", "FIRST_EPSS", "OSV", "SYNTHETIC", "LOCAL_IMPORT"] as const;
export const ThreatSourceSchema = z.enum(THREAT_SOURCES);
export type ThreatSource = z.infer<typeof ThreatSourceSchema>;

export const PROVENANCE_KINDS = ["synthetic-seed", "live-source", "cached-live", "local-import"] as const;
export const ProvenanceKindSchema = z.enum(PROVENANCE_KINDS);
export type ProvenanceKind = z.infer<typeof ProvenanceKindSchema>;

export const ProvenanceRecordSchema = z
  .object({
    kind: ProvenanceKindSchema,
    source: ThreatSourceSchema,
    sourceName: z.string().min(1).max(160),
    sourceRecordId: z.string().min(1).max(256),
    sourceUrl: HttpsUrlSchema.optional(),
    retrievedAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema.optional(),
    digestSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  })
  .strict()
  .superRefine((record, context) => {
    if (record.kind === "synthetic-seed" && record.source !== "SYNTHETIC") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["source"],
        message: "Synthetic provenance must use the SYNTHETIC source",
      });
    }
    if (record.kind !== "synthetic-seed" && record.source === "SYNTHETIC") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["source"],
        message: "The SYNTHETIC source requires synthetic-seed provenance",
      });
    }
    if ((record.kind === "live-source" || record.kind === "cached-live") && !record.sourceUrl) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sourceUrl"],
        message: "Live and cached source records require an HTTPS source URL",
      });
    }
  });
export type ProvenanceRecord = z.infer<typeof ProvenanceRecordSchema>;
export type ProvenanceRecordInput = z.input<typeof ProvenanceRecordSchema>;

const ORIGIN_PROVENANCE_KIND: Readonly<Record<DataOrigin, ProvenanceKind>> = {
  SYNTHETIC: "synthetic-seed",
  LIVE: "live-source",
  CACHED_LIVE: "cached-live",
  LOCAL_IMPORT: "local-import",
};

function validateDataOriginProvenance(
  dataOrigin: DataOrigin,
  provenance: readonly ProvenanceRecord[],
  context: z.RefinementCtx,
): void {
  const expectedKind = ORIGIN_PROVENANCE_KIND[dataOrigin];
  if (!provenance.some((record) => record.kind === expectedKind)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["provenance"],
      message: `${dataOrigin} records require ${expectedKind} provenance`,
    });
  }

  const containsSynthetic = provenance.some((record) => record.kind === "synthetic-seed");
  const containsNonSynthetic = provenance.some((record) => record.kind !== "synthetic-seed");
  if ((dataOrigin === "SYNTHETIC" && containsNonSynthetic) || (dataOrigin !== "SYNTHETIC" && containsSynthetic)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["provenance"],
      message: "Synthetic provenance cannot be mixed with non-synthetic record origins",
    });
  }
}

export const EvidenceReferenceSchema = z
  .object({
    source: ThreatSourceSchema,
    sourceName: z.string().min(1).max(160),
    sourceRecordId: z.string().min(1).max(256),
    sourceUrl: HttpsUrlSchema.optional(),
    retrievedAt: IsoDateTimeSchema,
    observedAt: IsoDateTimeSchema.optional(),
    note: z.string().max(1_000).optional(),
  })
  .strict();
export type EvidenceReference = z.infer<typeof EvidenceReferenceSchema>;

export const CONTROL_KINDS = [
  "NETWORK_ISOLATION",
  "ACCESS_RESTRICTION",
  "APPLICATION_CONTROL",
  "MONITORING",
  "CONFIGURATION_HARDENING",
  "OTHER",
] as const;
export const CompensatingControlKindSchema = z.enum(CONTROL_KINDS);
export type CompensatingControlKind = z.infer<typeof CompensatingControlKindSchema>;

export const CompensatingControlSchema = z
  .object({
    id: BoundedIdentifierSchema,
    name: z.string().min(1).max(160),
    kind: CompensatingControlKindSchema,
    description: z.string().max(2_000).optional(),
    effectiveness: ProbabilitySchema,
    active: z.boolean().default(true),
    verifiedAt: IsoDateTimeSchema.optional(),
    expiresAt: IsoDateTimeSchema.optional(),
  })
  .strict();
export type CompensatingControl = z.infer<typeof CompensatingControlSchema>;
export type CompensatingControlInput = z.input<typeof CompensatingControlSchema>;

export const ASSIGNMENT_STATUSES = ["ACTIVE", "REMEDIATED", "RISK_ACCEPTED", "REMOVED"] as const;
export const AssignmentStatusSchema = z.enum(ASSIGNMENT_STATUSES);
export type AssignmentStatus = z.infer<typeof AssignmentStatusSchema>;

export const AffectedAssetSchema = z
  .object({
    assignmentId: BoundedIdentifierSchema,
    assetId: BoundedIdentifierSchema,
    assetName: z.string().min(1).max(200),
    criticality: z.number().int().min(1).max(5),
    environment: AssetEnvironmentSchema,
    exposure: ExposureLevelSchema,
    owner: z.string().min(1).max(200).nullable().default(null),
    controls: z.array(CompensatingControlSchema).max(50).default([]),
    status: AssignmentStatusSchema.default("ACTIVE"),
    assignedAt: IsoDateTimeSchema,
    remediationTaskIds: z.array(BoundedIdentifierSchema).max(100).default([]),
  })
  .strict();
export type AffectedAsset = z.infer<typeof AffectedAssetSchema>;
export type AffectedAssetInput = z.input<typeof AffectedAssetSchema>;

export const AssetSchema = z
  .object({
    id: BoundedIdentifierSchema,
    name: z.string().min(1).max(200),
    description: z.string().max(2_000).optional(),
    criticality: z.number().int().min(1).max(5),
    environment: AssetEnvironmentSchema,
    owner: z.string().min(1).max(200).nullable().default(null),
    exposure: ExposureLevelSchema,
    controls: z.array(CompensatingControlSchema).max(50).default([]),
    vulnerabilityCount: z.number().int().nonnegative().default(0),
    dataOrigin: DataOriginSchema,
    provenance: z.array(ProvenanceRecordSchema).min(1).max(20),
    tags: z.array(z.string().min(1).max(64)).max(50).default([]),
  })
  .strict()
  .superRefine((asset, context) => {
    validateDataOriginProvenance(asset.dataOrigin, asset.provenance, context);
  });
export type Asset = z.infer<typeof AssetSchema>;
export type AssetInput = z.input<typeof AssetSchema>;

export const VulnerabilitySchema = z
  .object({
    id: CveIdSchema,
    summary: z.string().min(1).max(1_000),
    description: z.string().max(20_000).default(""),
    cvss: CvssScoreSchema.nullable().default(null),
    cvssVector: z.string().max(256).nullable().default(null),
    cvssVersion: z.enum(["2.0", "3.0", "3.1", "4.0"]).nullable().default(null),
    severity: CvssSeveritySchema.default("UNKNOWN"),
    epss: ProbabilitySchema.nullable().default(null),
    epssPercentile: ProbabilitySchema.nullable().default(null),
    isKev: z.boolean().default(false),
    exploitationEvidence: ExploitationEvidenceLevelSchema.default("NONE"),
    exploitationEvidenceSources: z.array(EvidenceReferenceSchema).max(20).default([]),
    officialState: OfficialStateSchema,
    vendors: z.array(z.string().min(1).max(160)).max(100).default([]),
    products: z.array(z.string().min(1).max(160)).max(100).default([]),
    publishedAt: IsoDateTimeSchema.nullable().default(null),
    updatedAt: IsoDateTimeSchema.nullable().default(null),
    remediationAvailable: z.boolean().nullable().default(null),
    remediationSummary: z.string().max(4_000).nullable().default(null),
    affectedAssets: z.array(AffectedAssetSchema).max(5_000).default([]),
    dataOrigin: DataOriginSchema,
    provenance: z.array(ProvenanceRecordSchema).min(1).max(50),
    references: z.array(HttpsUrlSchema).max(100).default([]),
  })
  .strict()
  .superRefine((vulnerability, context) => {
    if (
      vulnerability.exploitationEvidence !== "NONE" &&
      vulnerability.exploitationEvidenceSources.length === 0
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["exploitationEvidenceSources"],
        message: "Suspected or confirmed exploitation requires at least one evidence source",
      });
    }

    if (
      vulnerability.officialState === "KNOWN_EXPLOITED" &&
      !vulnerability.isKev &&
      vulnerability.exploitationEvidence !== "CONFIRMED"
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["officialState"],
        message: "KNOWN_EXPLOITED requires CISA KEV membership or confirmed exploitation evidence",
      });
    }

    validateDataOriginProvenance(vulnerability.dataOrigin, vulnerability.provenance, context);

    const hasCisaAttribution =
      vulnerability.provenance.some((record) => record.source === "CISA_KEV") ||
      vulnerability.exploitationEvidenceSources.some((record) => record.source === "CISA_KEV");
    if (vulnerability.dataOrigin !== "SYNTHETIC" && vulnerability.isKev && !hasCisaAttribution) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["isKev"],
        message: "Non-synthetic KEV membership requires CISA KEV attribution",
      });
    }
  });
export type Vulnerability = z.infer<typeof VulnerabilitySchema>;
export type VulnerabilityInput = z.input<typeof VulnerabilitySchema>;

export const REMEDIATION_TASK_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "VERIFYING",
  "VERIFIED",
  "FAILED",
  "CANCELLED",
] as const;
export const RemediationTaskStatusSchema = z.enum(REMEDIATION_TASK_STATUSES);
export type RemediationTaskStatus = z.infer<typeof RemediationTaskStatusSchema>;

export const VERIFICATION_EVIDENCE_KINDS = [
  "PATCH_VALIDATION",
  "VERSION_CHECK",
  "CONFIGURATION_REVIEW",
  "CONTROL_TEST",
  "OTHER",
] as const;
export const VerificationEvidenceKindSchema = z.enum(VERIFICATION_EVIDENCE_KINDS);

export const VerificationEvidenceSchema = z
  .object({
    id: BoundedIdentifierSchema,
    kind: VerificationEvidenceKindSchema,
    outcome: z.enum(["PASS", "FAIL"]),
    summary: z.string().min(1).max(4_000),
    recordedAt: IsoDateTimeSchema,
    recordedBy: z.string().min(1).max(200),
    reference: z.string().max(1_000).optional(),
  })
  .strict();
export type VerificationEvidence = z.infer<typeof VerificationEvidenceSchema>;

export const RemediationTaskSchema = z
  .object({
    id: BoundedIdentifierSchema,
    vulnerabilityId: CveIdSchema,
    assetId: BoundedIdentifierSchema,
    assignmentId: BoundedIdentifierSchema,
    title: z.string().min(1).max(300),
    owner: z.string().min(1).max(200),
    dueAt: IsoDateTimeSchema,
    notes: z.string().max(10_000).default(""),
    status: RemediationTaskStatusSchema,
    controls: z.array(CompensatingControlSchema).max(50).default([]),
    verificationEvidence: z.array(VerificationEvidenceSchema).max(100).default([]),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema,
  })
  .strict()
  .superRefine((task, context) => {
    const latestEvidence = task.verificationEvidence.reduce<VerificationEvidence | undefined>(
      (latest, evidence) => {
        if (!latest) return evidence;
        return Date.parse(evidence.recordedAt) >= Date.parse(latest.recordedAt) ? evidence : latest;
      },
      undefined,
    );

    if (task.status === "VERIFIED" && latestEvidence?.outcome !== "PASS") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["verificationEvidence"],
        message: "A verified task requires PASS as its latest verification outcome",
      });
    }
    if (task.status === "FAILED" && latestEvidence?.outcome !== "FAIL") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["verificationEvidence"],
        message: "A failed task requires FAIL as its latest verification outcome",
      });
    }
  });
export type RemediationTask = z.infer<typeof RemediationTaskSchema>;
export type RemediationTaskInput = z.input<typeof RemediationTaskSchema>;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export const JsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(JsonValueSchema),
    z.record(z.string(), JsonValueSchema),
  ]),
) as z.ZodType<JsonValue>;

export const AuditEventSchema = z
  .object({
    id: BoundedIdentifierSchema,
    actor: z.string().min(1).max(200),
    action: z.string().min(1).max(160),
    entityType: z.string().min(1).max(100),
    entityId: BoundedIdentifierSchema,
    timestamp: IsoDateTimeSchema,
    detail: z.record(z.string(), JsonValueSchema).default({}),
  })
  .strict();
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const PRIORITY_FACTOR_KEYS = [
  "exploitation",
  "epss",
  "cvss",
  "assetCriticality",
  "exposure",
  "remediationAvailability",
  "controls",
] as const;
export const PriorityFactorKeySchema = z.enum(PRIORITY_FACTOR_KEYS);
export type PriorityFactorKey = z.infer<typeof PriorityFactorKeySchema>;

const PriorityWeightsObjectSchema = z
  .object({
    exploitation: z.number().finite().nonnegative(),
    epss: z.number().finite().nonnegative(),
    cvss: z.number().finite().nonnegative(),
    assetCriticality: z.number().finite().nonnegative(),
    exposure: z.number().finite().nonnegative(),
    remediationAvailability: z.number().finite().nonnegative(),
    controls: z.number().finite().nonnegative(),
  })
  .strict();

export const PriorityWeightsSchema = PriorityWeightsObjectSchema.refine(
  (weights) => Object.values(weights).some((weight) => weight > 0),
  { message: "At least one priority weight must be greater than zero" },
);
export type PriorityWeights = z.infer<typeof PriorityWeightsSchema>;
export const PartialPriorityWeightsSchema = PriorityWeightsObjectSchema.partial().strict();
export type PartialPriorityWeights = z.infer<typeof PartialPriorityWeightsSchema>;

export const ProductSettingsSchema = z
  .object({
    priorityWeights: PriorityWeightsSchema,
    reducedMotion: z.boolean().default(false),
    ghostCommentaryEnabled: z.boolean().default(true),
    liveFeedsEnabled: z.boolean().default(false),
  })
  .strict();
export type ProductSettings = z.infer<typeof ProductSettingsSchema>;
export type ProductSettingsInput = z.input<typeof ProductSettingsSchema>;

export const ThreatQuerySchema = z
  .object({
    cveIds: z.array(CveIdSchema).max(500).default([]),
    modifiedSince: IsoDateTimeSchema.optional(),
    limit: z.number().int().min(1).max(2_000).default(250),
  })
  .strict();
export type ThreatQuery = z.infer<typeof ThreatQuerySchema>;
export type ThreatQueryInput = z.input<typeof ThreatQuerySchema>;

export const SourceHealthSchema = z
  .object({
    source: ThreatSourceSchema,
    status: z.enum(["FRESH", "STALE", "OFFLINE", "ERROR", "DISABLED"]),
    retrievedAt: IsoDateTimeSchema.nullable(),
    message: z.string().max(1_000).nullable().default(null),
    cacheHit: z.boolean().default(false),
  })
  .strict();
export type SourceHealth = z.infer<typeof SourceHealthSchema>;

export const RetryPolicySchema = z
  .object({
    maxAttempts: z.number().int().min(1).max(10),
    initialDelayMs: z.number().int().min(0).max(60_000),
    maximumDelayMs: z.number().int().min(0).max(300_000),
    multiplier: z.number().finite().min(1).max(10),
  })
  .strict()
  .refine((policy) => policy.maximumDelayMs >= policy.initialDelayMs, {
    message: "maximumDelayMs must be greater than or equal to initialDelayMs",
  });
export type RetryPolicy = z.infer<typeof RetryPolicySchema>;

export const FetchLimitsSchema = z
  .object({
    timeoutMs: z.number().int().min(100).max(120_000),
    maximumResponseBytes: z.number().int().min(1_024).max(20_000_000),
  })
  .strict();
export type FetchLimits = z.infer<typeof FetchLimitsSchema>;

export interface BoundedFetchRequest {
  readonly url: string;
  readonly method: "GET" | "POST";
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export interface BoundedFetchResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

export interface AdapterCacheEntry<T = unknown> {
  readonly value: T;
  readonly expiresAt: IsoDateTime;
  readonly digestSha256: string;
}

export interface FetchContext {
  readonly limits: FetchLimits;
  readonly retryPolicy: RetryPolicy;
  readonly clock: { readonly now: () => IsoDateTime };
  readonly boundedFetch: (request: BoundedFetchRequest) => Promise<BoundedFetchResponse>;
  readonly rateLimiter: {
    readonly schedule: <T>(source: ThreatSource, operation: () => Promise<T>) => Promise<T>;
  };
  readonly cache: {
    readonly get: <T>(key: string) => Promise<AdapterCacheEntry<T> | null>;
    readonly set: <T>(key: string, entry: AdapterCacheEntry<T>) => Promise<void>;
  };
}

export interface AdapterResult<T> {
  readonly source: ThreatSource;
  readonly records: readonly T[];
  readonly health: SourceHealth;
}

/** I/O is implemented by server adapters; shared owns only this contract. */
export interface ThreatAdapter<T> {
  readonly source: ThreatSource;
  fetch(query: ThreatQuery, context: FetchContext): Promise<AdapterResult<T>>;
}
