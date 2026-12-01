import { z } from "zod";

import {
  CvssScoreSchema,
  CvssSeveritySchema,
  ExposureLevelSchema,
  ExploitationEvidenceLevelSchema,
  ProbabilitySchema,
  RemediationTaskSchema,
  RemediationTaskStatusSchema,
  VulnerabilitySchema,
  type CvssSeverity,
  type ExposureLevel,
  type OfficialState,
  type RemediationTaskInput,
  type VulnerabilityInput,
} from "./schemas.js";

export const ELEVATED_EPSS_THRESHOLD = 0.1;

export const OfficialStateInputSchema = z
  .object({
    isKev: z.boolean().default(false),
    exploitationEvidence: ExploitationEvidenceLevelSchema.default("NONE"),
    cvss: CvssScoreSchema.nullable().default(null),
    severity: CvssSeveritySchema.optional(),
    epss: ProbabilitySchema.nullable().default(null),
    maxExposure: ExposureLevelSchema.nullable().default(null),
    remediationStatuses: z.array(RemediationTaskStatusSchema).default([]),
    allActiveAssignmentsAddressed: z.boolean().default(false),
  })
  .strict();
export type OfficialStateInput = z.input<typeof OfficialStateInputSchema>;

export function cvssSeverityForScore(score: number | null | undefined): CvssSeverity {
  if (score === null || score === undefined) return "UNKNOWN";
  const validated = CvssScoreSchema.parse(score);
  if (validated === 0) return "NONE";
  if (validated <= 3.9) return "LOW";
  if (validated <= 6.9) return "MEDIUM";
  if (validated <= 8.9) return "HIGH";
  return "CRITICAL";
}

const EXPOSURE_RANK: Readonly<Record<ExposureLevel, number>> = {
  INTERNAL: 0,
  LIMITED: 1,
  INTERNET: 2,
};

export function highestExposure(exposures: readonly ExposureLevel[]): ExposureLevel | null {
  let highest: ExposureLevel | null = null;
  for (const exposure of exposures) {
    if (highest === null || EXPOSURE_RANK[exposure] > EXPOSURE_RANK[highest]) {
      highest = exposure;
    }
  }
  return highest;
}

/**
 * Derives evidence-based lifecycle state. This function never treats CVSS or
 * EPSS as proof of exploitation.
 */
export function deriveOfficialState(input: OfficialStateInput): OfficialState {
  const value = OfficialStateInputSchema.parse(input);
  const statuses = value.remediationStatuses;
  const hasActiveTask = statuses.some(
    (status) => status === "OPEN" || status === "IN_PROGRESS" || status === "VERIFYING",
  );
  const hasFailedVerification = statuses.includes("FAILED");
  const hasVerifiedTask = statuses.includes("VERIFIED");

  if (
    value.allActiveAssignmentsAddressed &&
    hasVerifiedTask &&
    !hasActiveTask &&
    !hasFailedVerification
  ) {
    return "REMEDIATED";
  }
  if (hasFailedVerification) return "REOPENED";
  if (hasActiveTask) return "REMEDIATION_IN_PROGRESS";
  if (value.isKev || value.exploitationEvidence === "CONFIRMED") return "KNOWN_EXPLOITED";

  const severity =
    value.severity === undefined || value.severity === "UNKNOWN"
      ? cvssSeverityForScore(value.cvss)
      : value.severity;
  const hasHighSeverity = severity === "HIGH" || severity === "CRITICAL";
  if (hasHighSeverity && value.maxExposure === "INTERNET") return "CRITICAL";

  if (
    value.exploitationEvidence === "SUSPECTED" ||
    (value.epss !== null && value.epss >= ELEVATED_EPSS_THRESHOLD)
  ) {
    return "WATCHLIST";
  }
  return "DORMANT";
}

export function deriveOfficialStateFromVulnerability(
  vulnerabilityInput: VulnerabilityInput,
  taskInputs: readonly RemediationTaskInput[] = [],
): OfficialState {
  const vulnerability = VulnerabilitySchema.parse(vulnerabilityInput);
  const relevantAssignments = vulnerability.affectedAssets.filter(
    (assignment) => assignment.status !== "REMOVED",
  );
  const assignmentsById = new Map(
    relevantAssignments.map((assignment) => [assignment.assignmentId, assignment]),
  );
  const tasks = taskInputs
    .map((task) => RemediationTaskSchema.parse(task))
    .filter((task) => {
      const assignment = assignmentsById.get(task.assignmentId);
      return (
        task.vulnerabilityId === vulnerability.id &&
        assignment !== undefined &&
        assignment.assetId === task.assetId
      );
    });
  const allActiveAssignmentsAddressed =
    relevantAssignments.length > 0 &&
    relevantAssignments.every(
      (assignment) =>
        assignment.status === "REMEDIATED" &&
        tasks.some(
          (task) =>
            task.assignmentId === assignment.assignmentId &&
            task.status === "VERIFIED",
        ),
    );

  return deriveOfficialState({
    isKev: vulnerability.isKev,
    exploitationEvidence: vulnerability.exploitationEvidence,
    cvss: vulnerability.cvss,
    severity: vulnerability.severity,
    epss: vulnerability.epss,
    maxExposure: highestExposure(
      relevantAssignments.map((assignment) => assignment.exposure),
    ),
    remediationStatuses: tasks.map((task) => task.status),
    allActiveAssignmentsAddressed,
  });
}
