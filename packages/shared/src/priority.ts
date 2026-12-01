import { z } from "zod";

import {
  AffectedAssetSchema,
  CvssScoreSchema,
  ExploitationEvidenceLevelSchema,
  PartialPriorityWeightsSchema,
  PriorityFactorKeySchema,
  PriorityWeightsSchema,
  ProbabilitySchema,
  VulnerabilitySchema,
  type AffectedAsset,
  type PartialPriorityWeights,
  type PriorityFactorKey,
  type PriorityWeights,
  type VulnerabilityInput,
} from "./schemas.js";

export const DEFAULT_PRIORITY_WEIGHTS: Readonly<PriorityWeights> = Object.freeze({
  exploitation: 30,
  epss: 18,
  cvss: 14,
  assetCriticality: 16,
  exposure: 14,
  remediationAvailability: 4,
  controls: 4,
});

export const PriorityInputSchema = z
  .object({
    isKev: z.boolean().default(false),
    exploitationEvidence: ExploitationEvidenceLevelSchema.default("NONE"),
    epss: ProbabilitySchema.nullable().default(null),
    cvss: CvssScoreSchema.nullable().default(null),
    affectedAssets: z.array(AffectedAssetSchema).max(5_000).default([]),
    remediationAvailable: z.boolean().nullable().default(null),
  })
  .strict();
export type PriorityInput = z.input<typeof PriorityInputSchema>;

export const PRIORITY_CATEGORIES = ["LOW", "MODERATE", "HIGH", "CRITICAL"] as const;
export const PriorityCategorySchema = z.enum(PRIORITY_CATEGORIES);
export type PriorityCategory = z.infer<typeof PriorityCategorySchema>;

export const PriorityFactorBreakdownSchema = z
  .object({
    factor: PriorityFactorKeySchema,
    label: z.string().min(1),
    rawValue: z.number().finite().nullable(),
    normalizedValue: ProbabilitySchema,
    configuredWeight: z.number().finite().nonnegative(),
    normalizedWeight: ProbabilitySchema,
    weightedContribution: z.number().finite().min(0).max(100),
    missing: z.boolean(),
    evidence: z.string().min(1).max(1_000),
  })
  .strict();
export type PriorityFactorBreakdown = z.infer<typeof PriorityFactorBreakdownSchema>;

export const PriorityResultSchema = z
  .object({
    score: z.number().finite().min(0).max(100),
    category: PriorityCategorySchema,
    label: z.literal("Internal priority — not CVSS or EPSS"),
    weights: PriorityWeightsSchema,
    breakdown: z.array(PriorityFactorBreakdownSchema).length(7),
  })
  .strict();
export type PriorityResult = z.infer<typeof PriorityResultSchema>;

function round(value: number, places = 4): number {
  const multiplier = 10 ** places;
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

export function normalizePriorityWeights(
  overrides: PartialPriorityWeights = {},
): PriorityWeights {
  const partial = PartialPriorityWeightsSchema.parse(overrides);
  const configured = PriorityWeightsSchema.parse({
    ...DEFAULT_PRIORITY_WEIGHTS,
    ...partial,
  });
  const maximum = Math.max(...Object.values(configured));
  const scaledTotal = Object.values(configured).reduce(
    (sum, weight) => sum + weight / maximum,
    0,
  );
  const normalize = (weight: number): number => (weight / maximum) / scaledTotal;

  return {
    exploitation: normalize(configured.exploitation),
    epss: normalize(configured.epss),
    cvss: normalize(configured.cvss),
    assetCriticality: normalize(configured.assetCriticality),
    exposure: normalize(configured.exposure),
    remediationAvailability: normalize(configured.remediationAvailability),
    controls: normalize(configured.controls),
  };
}

function categoryForScore(score: number): PriorityCategory {
  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 25) return "MODERATE";
  return "LOW";
}

function activeAssignments(assignments: readonly AffectedAsset[]): readonly AffectedAsset[] {
  return assignments.filter((assignment) => assignment.status === "ACTIVE");
}

function createBreakdown(
  factor: PriorityFactorKey,
  label: string,
  rawValue: number | null,
  normalizedValue: number,
  configuredWeight: number,
  normalizedWeight: number,
  missing: boolean,
  evidence: string,
): PriorityFactorBreakdown {
  return {
    factor,
    label,
    rawValue,
    normalizedValue: round(normalizedValue, 6),
    configuredWeight,
    normalizedWeight: round(normalizedWeight, 8),
    weightedContribution: round(normalizedValue * normalizedWeight * 100),
    missing,
    evidence,
  };
}

/** Calculates the product's explainable score; it is intentionally not CVSS or EPSS. */
export function calculatePriority(
  input: PriorityInput,
  weightOverrides: PartialPriorityWeights = {},
): PriorityResult {
  const value = PriorityInputSchema.parse(input);
  const configuredWeights = PriorityWeightsSchema.parse({
    ...DEFAULT_PRIORITY_WEIGHTS,
    ...PartialPriorityWeightsSchema.parse(weightOverrides),
  });
  const weights = normalizePriorityWeights(weightOverrides);
  const assignments = activeAssignments(value.affectedAssets);

  const exploitation = value.isKev || value.exploitationEvidence === "CONFIRMED"
    ? 1
    : value.exploitationEvidence === "SUSPECTED"
      ? 0.45
      : 0;
  const exploitationEvidence = value.isKev
    ? "CISA KEV membership is present in the supplied record"
    : value.exploitationEvidence === "CONFIRMED"
      ? "Confirmed exploitation evidence is present in the supplied record"
      : value.exploitationEvidence === "SUSPECTED"
        ? "Only suspected exploitation evidence is present"
        : "No KEV membership or exploitation evidence is supplied";

  const epss = value.epss ?? 0;
  const cvss = value.cvss === null ? 0 : value.cvss / 10;
  const maxCriticality = assignments.length > 0
    ? Math.max(...assignments.map((assignment) => assignment.criticality))
    : null;
  const criticality = maxCriticality === null ? 0 : maxCriticality / 5;

  const exposureValues = assignments.map((assignment) => {
    if (assignment.exposure === "INTERNET") return 1;
    if (assignment.exposure === "LIMITED") return 0.5;
    return 0.15;
  });
  const exposure = exposureValues.length > 0 ? Math.max(...exposureValues) : 0;

  const remediation = value.remediationAvailable === true ? 1 : 0.35;
  const activeControls = assignments.flatMap((assignment) =>
    assignment.controls.filter((control) => control.active),
  );
  const strongestControl = activeControls.length > 0
    ? Math.max(...activeControls.map((control) => control.effectiveness))
    : null;
  const residualControlRisk = strongestControl === null ? 1 : 1 - strongestControl;

  const breakdown: PriorityFactorBreakdown[] = [
    createBreakdown(
      "exploitation",
      "Known exploitation evidence",
      exploitation,
      exploitation,
      configuredWeights.exploitation,
      weights.exploitation,
      false,
      exploitationEvidence,
    ),
    createBreakdown(
      "epss",
      "EPSS probability",
      value.epss,
      epss,
      configuredWeights.epss,
      weights.epss,
      value.epss === null,
      value.epss === null
        ? "EPSS is missing and contributes 0"
        : `Supplied EPSS probability is ${round(value.epss * 100, 2)}%`,
    ),
    createBreakdown(
      "cvss",
      "CVSS base score",
      value.cvss,
      cvss,
      configuredWeights.cvss,
      weights.cvss,
      value.cvss === null,
      value.cvss === null
        ? "CVSS is missing and contributes 0"
        : `Supplied CVSS score is ${value.cvss} out of 10`,
    ),
    createBreakdown(
      "assetCriticality",
      "Asset criticality",
      maxCriticality,
      criticality,
      configuredWeights.assetCriticality,
      weights.assetCriticality,
      maxCriticality === null,
      maxCriticality === null
        ? "No active asset assignment is supplied and criticality contributes 0"
        : `Highest active asset criticality is ${maxCriticality} out of 5`,
    ),
    createBreakdown(
      "exposure",
      "Local exposure",
      exposureValues.length > 0 ? exposure : null,
      exposure,
      configuredWeights.exposure,
      weights.exposure,
      exposureValues.length === 0,
      exposureValues.length === 0
        ? "No active asset exposure is supplied and exposure contributes 0"
        : `Highest normalized local exposure is ${exposure}`,
    ),
    createBreakdown(
      "remediationAvailability",
      "Remediation availability",
      value.remediationAvailable === null ? null : Number(value.remediationAvailable),
      remediation,
      configuredWeights.remediationAvailability,
      weights.remediationAvailability,
      value.remediationAvailable === null,
      value.remediationAvailable === true
        ? "A remediation is available"
        : value.remediationAvailable === false
          ? "No remediation is currently available; the defined fallback contribution is 0.35"
          : "Remediation availability is missing; the defined fallback contribution is 0.35",
    ),
    createBreakdown(
      "controls",
      "Risk remaining after controls",
      strongestControl,
      residualControlRisk,
      configuredWeights.controls,
      weights.controls,
      strongestControl === null,
      strongestControl === null
        ? "No active compensating control is supplied; residual control risk is 1"
        : `Strongest active control effectiveness is ${round(strongestControl * 100, 2)}%`,
    ),
  ];

  const score = round(
    breakdown.reduce((sum, factor) => sum + factor.normalizedValue * factor.normalizedWeight * 100, 0),
    2,
  );

  return PriorityResultSchema.parse({
    score,
    category: categoryForScore(score),
    label: "Internal priority — not CVSS or EPSS",
    weights,
    breakdown,
  });
}

export function priorityInputFromVulnerability(
  vulnerabilityInput: VulnerabilityInput,
): PriorityInput {
  const vulnerability = VulnerabilitySchema.parse(vulnerabilityInput);
  return {
    isKev: vulnerability.isKev,
    exploitationEvidence: vulnerability.exploitationEvidence,
    epss: vulnerability.epss,
    cvss: vulnerability.cvss,
    affectedAssets: vulnerability.affectedAssets,
    remediationAvailable: vulnerability.remediationAvailable,
  };
}
