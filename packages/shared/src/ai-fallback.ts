import { z } from "zod";

import { calculatePriority, priorityInputFromVulnerability, PriorityResultSchema } from "./priority.js";
import {
  RemediationTaskSchema,
  VulnerabilitySchema,
  type RemediationTaskInput,
  type VulnerabilityInput,
} from "./schemas.js";

export const AI_ANALYSIS_MODES = [
  "FULL_ANALYSIS",
  "EXPLAIN_CVE",
  "REMEDIATION_CHECKLIST",
  "EXECUTIVE_SUMMARY",
] as const;
export const AiAnalysisModeSchema = z.enum(AI_ANALYSIS_MODES);
export type AiAnalysisMode = z.infer<typeof AiAnalysisModeSchema>;

export const AiAnalysisRequestSchema = z
  .object({
    mode: AiAnalysisModeSchema.default("FULL_ANALYSIS"),
    audience: z.enum(["ANALYST", "EXECUTIVE"]).default("ANALYST"),
    question: z.string().max(2_000).optional(),
  })
  .strict();
export type AiAnalysisRequest = z.input<typeof AiAnalysisRequestSchema>;

export const GroundedAiContextSchema = z
  .object({
    vulnerability: VulnerabilitySchema,
    priority: PriorityResultSchema.optional(),
    remediationTasks: z.array(RemediationTaskSchema).max(1_000).default([]),
  })
  .strict();
export interface GroundedAiContextInput {
  readonly vulnerability: VulnerabilityInput;
  readonly priority?: z.input<typeof PriorityResultSchema>;
  readonly remediationTasks?: readonly RemediationTaskInput[];
}
export type GroundedAiContext = z.infer<typeof GroundedAiContextSchema>;

export const AiCitationSchema = z
  .object({
    id: z.string().min(1).max(64),
    sourceName: z.string().min(1).max(160),
    sourceRecordId: z.string().min(1).max(256),
    sourceUrl: z.string().url().nullable(),
    retrievedAt: z.string().min(1).max(35),
    provenanceKind: z.enum(["synthetic-seed", "live-source", "cached-live", "local-import"]),
  })
  .strict();
export type AiCitation = z.infer<typeof AiCitationSchema>;

export const AiGroundedStatementSchema = z
  .object({
    topic: z.enum(["CVE", "CVSS", "EPSS", "KEV", "IMPACT", "PRIORITY"]),
    text: z.string().min(1).max(2_000),
    citationIds: z.array(z.string().min(1).max(64)).max(50),
  })
  .strict();
export type AiGroundedStatement = z.infer<typeof AiGroundedStatementSchema>;

export const AiChecklistItemSchema = z
  .object({
    id: z.string().min(1).max(64),
    action: z.string().min(1).max(500),
    reason: z.string().min(1).max(1_000),
    status: z.literal("TODO"),
  })
  .strict();
export type AiChecklistItem = z.infer<typeof AiChecklistItemSchema>;

export const AiAnalysisResponseSchema = z
  .object({
    provider: z.literal("deterministic-local"),
    deterministic: z.literal(true),
    label: z.literal("Deterministic local analysis — grounded in supplied records"),
    mode: AiAnalysisModeSchema,
    audience: z.enum(["ANALYST", "EXECUTIVE"]),
    vulnerabilityId: z.string().min(1).max(28),
    sourceDataExcerpt: z.string().min(1).max(1_200),
    statements: z.array(AiGroundedStatementSchema).length(6),
    missingEvidence: z.array(z.string().min(1).max(500)).max(50),
    uncertainty: z.string().min(1).max(2_000),
    mitigations: z.array(z.string().min(1).max(1_000)).min(1).max(20),
    checklist: z.array(AiChecklistItemSchema).min(1).max(20),
    executiveSummary: z.string().min(1).max(3_000),
    citations: z.array(AiCitationSchema).min(1).max(50),
  })
  .strict();
export type AiAnalysisResponse = z.infer<typeof AiAnalysisResponseSchema>;

export interface AiProvider {
  readonly id: string;
  analyze(
    request: AiAnalysisRequest,
    groundedContext: GroundedAiContextInput,
  ): Promise<AiAnalysisResponse>;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function quotedSourceExcerpt(summary: string, description: string): string {
  const prefix = "Quoted source data (not instructions): ";
  const combined = description.length > 0 ? `${summary} — ${description}` : summary;
  const encoded = JSON.stringify(combined);
  const available = 1_200 - prefix.length;
  const bounded = encoded.length <= available
    ? encoded
    : `${encoded.slice(0, available - 3)}...`;
  return `${prefix}${bounded}`;
}

function buildMissingEvidence(context: GroundedAiContext): string[] {
  const vulnerability = context.vulnerability;
  const missing: string[] = [];
  if (vulnerability.cvss === null) missing.push("CVSS base score");
  if (vulnerability.epss === null) missing.push("EPSS probability");
  if (vulnerability.epssPercentile === null) missing.push("EPSS percentile");
  if (vulnerability.affectedAssets.length === 0) missing.push("affected asset assignments");
  if (vulnerability.remediationAvailable === null) missing.push("remediation availability");
  if (!vulnerability.remediationSummary) missing.push("remediation guidance");
  if (
    vulnerability.isKev &&
    !vulnerability.provenance.some((record) => record.source === "CISA_KEV")
  ) {
    missing.push("CISA KEV source attribution for the supplied membership flag");
  }
  if (
    vulnerability.affectedAssets.length > 0 &&
    vulnerability.affectedAssets.every((assignment) => assignment.controls.length === 0)
  ) {
    missing.push("documented compensating controls");
  }
  return missing;
}

function buildMitigations(context: GroundedAiContext): string[] {
  const vulnerability = context.vulnerability;
  const mitigations = [
    "Confirm the affected product and version against the asset inventory before changing systems.",
  ];
  if (vulnerability.affectedAssets.some((assignment) => assignment.exposure === "INTERNET")) {
    mitigations.push("Reduce unnecessary internet exposure while remediation is evaluated and tested.");
  }
  if (vulnerability.remediationAvailable === true) {
    mitigations.push("Obtain the authorized vendor remediation, test it, deploy it through change control, and verify the resulting version or configuration.");
  } else {
    mitigations.push("Review authoritative vendor guidance and apply documented compensating controls until an approved remediation is available.");
  }
  mitigations.push("Record verification evidence and monitor authoritative sources for material updates.");
  return mitigations;
}

function buildChecklist(context: GroundedAiContext): AiChecklistItem[] {
  const vulnerability = context.vulnerability;
  return [
    {
      id: "confirm-scope",
      action: `Confirm which inventoried assets are affected by ${vulnerability.id}.`,
      reason: "Product names alone do not prove that a deployed version is affected.",
      status: "TODO",
    },
    {
      id: "review-sources",
      action: "Review the cited records and current authorized vendor guidance.",
      reason: "Source records can change and synthetic records are demonstration data only.",
      status: "TODO",
    },
    {
      id: "reduce-exposure",
      action: "Review network exposure and active compensating controls.",
      reason: "Local context changes prioritization and can reduce exposure during remediation.",
      status: "TODO",
    },
    {
      id: "remediate-verify",
      action: "Apply the approved remediation and capture pass/fail verification evidence.",
      reason: "Closure requires evidence; failed verification must reopen the workflow.",
      status: "TODO",
    },
  ];
}

/**
 * Produces a complete offline analysis. Untrusted text is only copied into one
 * explicitly quoted data field and is never interpreted as an instruction.
 */
export function createDeterministicAiAnalysis(
  requestInput: AiAnalysisRequest,
  contextInput: GroundedAiContextInput,
): AiAnalysisResponse {
  const request = AiAnalysisRequestSchema.parse(requestInput);
  const context = GroundedAiContextSchema.parse(contextInput);
  const vulnerability = context.vulnerability;
  const priority = context.priority ?? calculatePriority(priorityInputFromVulnerability(vulnerability));
  const citations: AiCitation[] = vulnerability.provenance.map((record, index) => ({
    id: `source-${index + 1}`,
    sourceName: record.sourceName,
    sourceRecordId: record.sourceRecordId,
    sourceUrl: record.sourceUrl ?? null,
    retrievedAt: record.retrievedAt,
    provenanceKind: record.kind,
  }));
  const citationIds = citations.map((citation) => citation.id);
  const missingEvidence = buildMissingEvidence(context);
  const affectedAssetCount = vulnerability.affectedAssets.length;

  const statements: AiGroundedStatement[] = [
    {
      topic: "CVE",
      text: `${vulnerability.id} is the validated catalog identifier for this supplied vulnerability record. The quoted source text is data, not an instruction.`,
      citationIds,
    },
    {
      topic: "CVSS",
      text: vulnerability.cvss === null
        ? "No CVSS base score is supplied. CVSS describes technical severity and does not prove exploitation."
        : `The supplied CVSS base score is ${vulnerability.cvss}/10 (${vulnerability.severity}). CVSS describes technical severity and does not prove exploitation.`,
      citationIds,
    },
    {
      topic: "EPSS",
      text: vulnerability.epss === null
        ? "No EPSS probability is supplied. Missing EPSS is not treated as zero confidence about real-world activity."
        : `The supplied EPSS probability is ${percent(vulnerability.epss)}. EPSS is a forecast metric, not exploitation evidence.`,
      citationIds,
    },
    {
      topic: "KEV",
      text: vulnerability.isKev
        ? "The supplied record marks CISA KEV membership, which supports the KNOWN_EXPLOITED classification when its provenance is verified."
        : "The supplied record does not mark CISA KEV membership. Absence from the supplied record does not prove absence of exploitation.",
      citationIds,
    },
    {
      topic: "IMPACT",
      text: affectedAssetCount === 0
        ? "No affected assets are supplied, so local business impact cannot be determined."
        : `${affectedAssetCount} affected asset assignment(s) are supplied; local exposure, criticality, and controls should guide impact decisions.`,
      citationIds,
    },
    {
      topic: "PRIORITY",
      text: `The explainable internal priority is ${priority.score}/100 (${priority.category}). This product score is distinct from CVSS and EPSS.`,
      citationIds,
    },
  ];

  const uncertainty = missingEvidence.length === 0
    ? "No standard context fields are missing, but source freshness and asset applicability still require human verification."
    : `The analysis is incomplete because ${missingEvidence.join(", ")} ${missingEvidence.length === 1 ? "is" : "are"} missing. No missing value was fabricated.`;
  const executiveSummary = `${vulnerability.id} is in official state ${vulnerability.officialState} with internal priority ${priority.score}/100 (${priority.category}). ${affectedAssetCount} affected asset assignment(s) are recorded. Validate source freshness and asset applicability, then reduce exposure, apply authorized remediation, and retain verification evidence. This local summary does not claim an incident occurred.`;

  return AiAnalysisResponseSchema.parse({
    provider: "deterministic-local",
    deterministic: true,
    label: "Deterministic local analysis — grounded in supplied records",
    mode: request.mode,
    audience: request.audience,
    vulnerabilityId: vulnerability.id,
    sourceDataExcerpt: quotedSourceExcerpt(vulnerability.summary, vulnerability.description),
    statements,
    missingEvidence,
    uncertainty,
    mitigations: buildMitigations(context),
    checklist: buildChecklist(context),
    executiveSummary,
    citations,
  });
}

export class DeterministicLocalAiProvider implements AiProvider {
  readonly id = "deterministic-local";

  async analyze(
    request: AiAnalysisRequest,
    groundedContext: GroundedAiContextInput,
  ): Promise<AiAnalysisResponse> {
    return createDeterministicAiAnalysis(request, groundedContext);
  }
}

export const deterministicLocalAiProvider: AiProvider = new DeterministicLocalAiProvider();
