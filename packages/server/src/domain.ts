import * as sharedNamespace from '@zdc/shared';
import { z } from 'zod';

// Keep every uncertain shared-package symbol in this module. Once @zdc/shared's
// barrel is finalized, only the candidate list below needs to change.
const shared = (() => {
  const namespace = sharedNamespace as Record<string, unknown>;
  const defaultExport = namespace.default;
  return defaultExport && typeof defaultExport === 'object'
    ? { ...(defaultExport as Record<string, unknown>), ...namespace }
    : namespace;
})();

export const cveIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^CVE-(?:19|20)\d{2}-\d{4,}$/u, 'Expected a valid CVE identifier');

export const severitySchema = z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN']);
export type Severity = z.infer<typeof severitySchema>;

export const exploitationEvidenceSchema = z.enum(['NONE', 'SUSPECTED', 'CONFIRMED']);
export type ExploitationEvidence = z.infer<typeof exploitationEvidenceSchema>;

export const officialStateSchema = z.enum([
  'DORMANT',
  'WATCHLIST',
  'CRITICAL',
  'KNOWN_EXPLOITED',
  'REMEDIATION_IN_PROGRESS',
  'REMEDIATED',
  'REOPENED',
]);
export type OfficialState = z.infer<typeof officialStateSchema>;

export const exposureSchema = z.enum(['INTERNAL', 'LIMITED', 'INTERNET']);
export type Exposure = z.infer<typeof exposureSchema>;

export const remediationStatusSchema = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'VERIFYING',
  'VERIFIED',
  'FAILED',
  'CANCELLED',
]);
export type RemediationStatus = z.infer<typeof remediationStatusSchema>;

export const controlSchema = z.object({
  name: z.string().trim().min(1).max(120),
  effectiveness: z.number().min(0).max(1),
  notes: z.string().trim().max(2_000).optional(),
});
export type CompensatingControl = z.infer<typeof controlSchema>;

export const provenanceSchema = z.object({
  sourceName: z.string().trim().min(1).max(80),
  sourceUrl: z.string().url().max(2_048).optional(),
  sourceRecordId: z.string().trim().min(1).max(240),
  retrievedAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }).optional(),
  synthetic: z.boolean().default(false),
});
export type Provenance = z.infer<typeof provenanceSchema>;

export const vulnerabilitySchema = z.object({
  id: cveIdSchema,
  summary: z.string().trim().min(1).max(2_000),
  description: z.string().trim().max(20_000).default(''),
  vendor: z.string().trim().max(200).nullable().default(null),
  product: z.string().trim().max(200).nullable().default(null),
  publishedAt: z.string().datetime({ offset: true }).nullable().default(null),
  updatedAt: z.string().datetime({ offset: true }).nullable().default(null),
  retrievedAt: z.string().datetime({ offset: true }),
  cvss: z.number().min(0).max(10).nullable().default(null),
  severity: severitySchema.default('UNKNOWN'),
  epss: z.number().min(0).max(1).nullable().default(null),
  epssPercentile: z.number().min(0).max(1).nullable().default(null),
  isKev: z.boolean().default(false),
  exploitationEvidence: exploitationEvidenceSchema.default('NONE'),
  exploitationEvidenceSource: z.string().trim().max(2_048).nullable().default(null),
  officialState: officialStateSchema.default('DORMANT'),
  remediationAvailable: z.boolean().default(false),
  provenance: z.array(provenanceSchema).max(32).default([]),
});
export type Vulnerability = z.infer<typeof vulnerabilitySchema>;

export const assetSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  criticality: z.number().int().min(1).max(5),
  environment: z.string().trim().min(1).max(80),
  owner: z.string().trim().min(1).max(160),
  exposure: exposureSchema,
  controls: z.array(controlSchema).max(30).default([]),
  vulnerabilityCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});
export type Asset = z.infer<typeof assetSchema>;

// Inventory listings also carry the sorted CVE IDs linked to each asset, so the
// Asset Inventory view can show relationships without one request per asset.
export const assetInventorySchema = assetSchema.extend({
  vulnerabilityIds: z.array(cveIdSchema).max(10_000),
});
export type AssetInventoryItem = z.infer<typeof assetInventorySchema>;

export const remediationSchema = z.object({
  id: z.string().uuid(),
  vulnerabilityId: cveIdSchema,
  assetId: z.string().uuid().nullable().default(null),
  owner: z.string().trim().min(1).max(160),
  dueDate: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(8_000).default(''),
  status: remediationStatusSchema,
  controls: z.array(controlSchema).max(30).default([]),
  verificationEvidence: z.string().trim().max(8_000).nullable().default(null),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});
export type Remediation = z.infer<typeof remediationSchema>;

export const weightKeys = [
  'exploitation',
  'epss',
  'cvss',
  'assetCriticality',
  'exposure',
  'remediationAvailability',
  'controls',
] as const;
export type WeightKey = (typeof weightKeys)[number];

export const weightsSchema = z.object({
  exploitation: z.number().finite().nonnegative(),
  epss: z.number().finite().nonnegative(),
  cvss: z.number().finite().nonnegative(),
  assetCriticality: z.number().finite().nonnegative(),
  exposure: z.number().finite().nonnegative(),
  remediationAvailability: z.number().finite().nonnegative(),
  controls: z.number().finite().nonnegative(),
});
export type PriorityWeights = z.infer<typeof weightsSchema>;
export type PartialPriorityWeights = { [K in WeightKey]?: number | undefined };

export const defaultWeights: PriorityWeights = Object.freeze({
  exploitation: 30,
  epss: 18,
  cvss: 14,
  assetCriticality: 16,
  exposure: 14,
  remediationAvailability: 4,
  controls: 4,
});

export const priorityInputSchema = z.object({
  isKev: z.boolean().default(false),
  exploitationEvidence: exploitationEvidenceSchema.default('NONE'),
  epss: z.number().min(0).max(1).nullable().default(null),
  cvss: z.number().min(0).max(10).nullable().default(null),
  assetCriticality: z.number().int().min(1).max(5).nullable().default(null),
  exposure: exposureSchema.nullable().default(null),
  remediationAvailable: z.boolean().nullable().default(null),
  controls: z.array(controlSchema).max(30).default([]),
});
export type PriorityInput = z.infer<typeof priorityInputSchema>;

const contributionSchema = z.object({
  factor: z.enum(weightKeys),
  rawValue: z.number().min(0).max(1),
  weight: z.number().min(0).max(1),
  weightedContribution: z.number().min(0).max(100),
  label: z.string(),
  evidence: z.string(),
  missing: z.boolean(),
});

export const priorityResultSchema = z.object({
  score: z.number().min(0).max(100),
  category: z.enum(['LOW', 'MODERATE', 'HIGH', 'URGENT']),
  label: z.literal('Internal priority — not CVSS or EPSS'),
  normalizedWeights: weightsSchema,
  contributions: z.array(contributionSchema).length(weightKeys.length),
});
export type PriorityResult = z.infer<typeof priorityResultSchema>;

function candidateFunction(names: readonly string[]): ((...args: unknown[]) => unknown) | undefined {
  for (const name of names) {
    const candidate = shared[name];
    if (typeof candidate === 'function') return candidate as (...args: unknown[]) => unknown;
  }
  return undefined;
}

export function normalizeWeights(weights: PartialPriorityWeights = {}): PriorityWeights {
  const definedWeights = Object.fromEntries(
    Object.entries(weights).filter((entry): entry is [string, number] => entry[1] !== undefined),
  );
  const merged = weightsSchema.parse({ ...defaultWeights, ...definedWeights });
  const total = weightKeys.reduce((sum, key) => sum + merged[key], 0);
  if (total <= 0) throw new Error('At least one priority weight must be greater than zero');
  return Object.fromEntries(weightKeys.map((key) => [key, merged[key] / total])) as PriorityWeights;
}

function compatibilityPriority(input: PriorityInput, weights: PartialPriorityWeights): PriorityResult {
  const normalizedWeights = normalizeWeights(weights);
  const maxControlEffectiveness = input.controls.reduce(
    (maximum, control) => Math.max(maximum, control.effectiveness),
    0,
  );
  const exploitation = input.isKev || input.exploitationEvidence === 'CONFIRMED'
    ? 1
    : input.exploitationEvidence === 'SUSPECTED'
      ? 0.45
      : 0;
  const values: Record<WeightKey, { rawValue: number; missing: boolean; evidence: string; label: string }> = {
    exploitation: {
      rawValue: exploitation,
      missing: !input.isKev && input.exploitationEvidence === 'NONE',
      evidence: input.isKev
        ? 'CISA KEV membership or equivalent authoritative evidence is present.'
        : `Exploitation evidence: ${input.exploitationEvidence}.`,
      label: 'Known exploitation evidence',
    },
    epss: {
      rawValue: input.epss ?? 0,
      missing: input.epss === null,
      evidence: input.epss === null ? 'EPSS is missing and contributes 0.' : `EPSS probability is ${input.epss}.`,
      label: 'EPSS probability',
    },
    cvss: {
      rawValue: (input.cvss ?? 0) / 10,
      missing: input.cvss === null,
      evidence: input.cvss === null ? 'CVSS is missing and contributes 0.' : `CVSS base score is ${input.cvss}.`,
      label: 'CVSS base score',
    },
    assetCriticality: {
      rawValue: (input.assetCriticality ?? 0) / 5,
      missing: input.assetCriticality === null,
      evidence: input.assetCriticality === null
        ? 'Asset criticality is missing and contributes 0.'
        : `Maximum assigned asset criticality is ${input.assetCriticality}/5.`,
      label: 'Asset criticality',
    },
    exposure: {
      rawValue: input.exposure === 'INTERNET' ? 1 : input.exposure === 'LIMITED' ? 0.5 : input.exposure === 'INTERNAL' ? 0.15 : 0,
      missing: input.exposure === null,
      evidence: input.exposure === null ? 'Exposure is missing and contributes 0.' : `Highest local exposure is ${input.exposure}.`,
      label: 'Local exposure',
    },
    remediationAvailability: {
      rawValue: input.remediationAvailable === null ? 0 : input.remediationAvailable ? 1 : 0.35,
      missing: input.remediationAvailable === null,
      evidence: input.remediationAvailable === null
        ? 'Remediation availability is unknown and contributes 0.'
        : input.remediationAvailable
          ? 'A remediation is available.'
          : 'No remediation is currently recorded.',
      label: 'Remediation availability',
    },
    controls: {
      rawValue: 1 - maxControlEffectiveness,
      missing: input.controls.length === 0,
      evidence: input.controls.length === 0
        ? 'No compensating control is recorded; remaining risk is conservatively 1.'
        : `Strongest recorded control effectiveness is ${maxControlEffectiveness}.`,
      label: 'Risk remaining after controls',
    },
  };
  const contributions = weightKeys.map((factor) => ({
    factor,
    rawValue: values[factor].rawValue,
    weight: normalizedWeights[factor],
    weightedContribution: Number((values[factor].rawValue * normalizedWeights[factor] * 100).toFixed(4)),
    label: values[factor].label,
    evidence: values[factor].evidence,
    missing: values[factor].missing,
  }));
  const score = Number(
    Math.min(100, Math.max(0, contributions.reduce((sum, item) => sum + item.weightedContribution, 0))).toFixed(2),
  );
  return {
    score,
    category: score >= 80 ? 'URGENT' : score >= 60 ? 'HIGH' : score >= 35 ? 'MODERATE' : 'LOW',
    label: 'Internal priority — not CVSS or EPSS',
    normalizedWeights,
    contributions,
  };
}

export function calculatePriority(
  unparsedInput: PriorityInput,
  weights: PartialPriorityWeights = {},
): PriorityResult {
  const input = priorityInputSchema.parse(unparsedInput);
  const sharedFunction = candidateFunction(['calculatePriority', 'scorePriority', 'calculatePriorityScore']);
  if (sharedFunction) {
    try {
      const affectedAssets = input.assetCriticality !== null && input.exposure !== null
        ? [{
            assignmentId: 'server-priority-context',
            assetId: 'server-priority-asset',
            assetName: 'Local priority context',
            criticality: input.assetCriticality,
            environment: 'OTHER',
            exposure: input.exposure,
            owner: null,
            controls: input.controls.map((control, index) => ({
              id: `server-control-${index + 1}`,
              name: control.name,
              kind: 'OTHER',
              ...(control.notes ? { description: control.notes } : {}),
              effectiveness: control.effectiveness,
              active: true,
            })),
            status: 'ACTIVE',
            assignedAt: '2000-01-01T00:00:00.000Z',
            remediationTaskIds: [],
          }]
        : [];
      const result = sharedFunction({
        isKev: input.isKev,
        exploitationEvidence: input.exploitationEvidence,
        epss: input.epss,
        cvss: input.cvss,
        affectedAssets,
        remediationAvailable: input.remediationAvailable,
      }, weights);
      const direct = priorityResultSchema.safeParse(result);
      if (direct.success) return direct.data;
      const sharedResult = z.object({
        score: z.number().min(0).max(100),
        category: z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']),
        label: z.literal('Internal priority — not CVSS or EPSS'),
        weights: weightsSchema,
        breakdown: z.array(z.object({
          factor: z.enum(weightKeys),
          rawValue: z.number().nullable(),
          normalizedWeight: z.number().min(0).max(1),
          weightedContribution: z.number().min(0).max(100),
          label: z.string(),
          evidence: z.string(),
          missing: z.boolean(),
        }).passthrough()).length(weightKeys.length),
      }).safeParse(result);
      if (sharedResult.success) {
        return priorityResultSchema.parse({
          score: sharedResult.data.score,
          category: sharedResult.data.category === 'CRITICAL' ? 'URGENT' : sharedResult.data.category,
          label: sharedResult.data.label,
          normalizedWeights: sharedResult.data.weights,
          contributions: sharedResult.data.breakdown.map((item) => ({
            factor: item.factor,
            rawValue: item.rawValue ?? 0,
            weight: item.normalizedWeight,
            weightedContribution: item.weightedContribution,
            label: item.label,
            evidence: item.evidence,
            missing: item.missing,
          })),
        });
      }
    } catch {
      // A shared contract mismatch falls through to the validated compatibility path.
    }
  }
  return priorityResultSchema.parse(compatibilityPriority(input, weights));
}

export interface StateDerivationInput {
  allAssignmentsVerified: boolean;
  failedVerification: boolean;
  hasActiveTask: boolean;
  isKev: boolean;
  exploitationEvidence: ExploitationEvidence;
  severity: Severity;
  exposure: Exposure | null;
  epss: number | null;
}

export function deriveOfficialState(input: StateDerivationInput): OfficialState {
  const sharedFunction = candidateFunction(['deriveOfficialState', 'deriveVulnerabilityState']);
  if (sharedFunction) {
    try {
      const remediationStatuses = input.allAssignmentsVerified
        ? ['VERIFIED']
        : input.failedVerification
          ? ['FAILED']
          : input.hasActiveTask
            ? ['IN_PROGRESS']
            : [];
      const parsed = officialStateSchema.safeParse(sharedFunction({
        isKev: input.isKev,
        exploitationEvidence: input.exploitationEvidence,
        cvss: null,
        severity: input.severity,
        epss: input.epss,
        maxExposure: input.exposure,
        remediationStatuses,
        allActiveAssignmentsAddressed: input.allAssignmentsVerified,
      }));
      if (parsed.success) return parsed.data;
    } catch {
      // A shared contract mismatch falls through to the validated compatibility path.
    }
  }
  if (input.allAssignmentsVerified) return 'REMEDIATED';
  if (input.failedVerification) return 'REOPENED';
  if (input.hasActiveTask) return 'REMEDIATION_IN_PROGRESS';
  if (input.isKev || input.exploitationEvidence === 'CONFIRMED') return 'KNOWN_EXPLOITED';
  if ((input.severity === 'HIGH' || input.severity === 'CRITICAL') && input.exposure === 'INTERNET') return 'CRITICAL';
  if ((input.epss ?? 0) >= 0.1 || input.exploitationEvidence === 'SUSPECTED') return 'WATCHLIST';
  return 'DORMANT';
}

const allowedTransitions: Readonly<Record<RemediationStatus, readonly RemediationStatus[]>> = {
  OPEN: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['VERIFYING', 'CANCELLED'],
  VERIFYING: ['VERIFIED', 'FAILED'],
  VERIFIED: [],
  FAILED: ['IN_PROGRESS', 'CANCELLED'],
  CANCELLED: [],
};

export function canTransitionRemediation(from: RemediationStatus, to: RemediationStatus): boolean {
  const sharedFunction = candidateFunction(['canTransitionRemediation', 'isValidRemediationTransition', 'canTransition']);
  if (sharedFunction) {
    const result = sharedFunction(from, to);
    if (typeof result === 'boolean') return result;
  }
  return allowedTransitions[from].includes(to);
}

// Strategies accepted by POST /api/simulations. The baseline is always standard patching after
// the entered patch delay (shared model profile STANDARD_PATCH).
//
// Explicit values, one per web simulator option. The browser fallback
// (packages/web/src/lib/simulation.ts) applies the same mapping onto the strategy profiles of
// the shared model (packages/shared/src/simulation.ts):
//   ACCELERATED_PATCH    "Accelerated patch"    -> ACCELERATED_PATCH: patch in half the delay.
//   ISOLATE_THEN_PATCH   "Isolate, then patch"  -> PATCH_AND_ISOLATE: cut exposure and strengthen
//                                                  controls now, patch within at most 3 days.
//   COMPENSATING_CONTROL "Compensating control" -> CONTROL_HARDENING: stronger control, same delay.
//   RISK_ACCEPTANCE      "Risk acceptance"      -> no change: the selected outcome is the baseline.
// Legacy values stay accepted with their earlier model profiles:
//   IMMEDIATE_PATCH -> PATCH_AND_ISOLATE, STAGED_PATCH -> ACCELERATED_PATCH,
//   SEGMENTATION_FIRST -> NETWORK_ISOLATION, MONITOR_ONLY -> no change (baseline).
export const simulationStrategySchema = z.enum([
  'ACCELERATED_PATCH',
  'ISOLATE_THEN_PATCH',
  'COMPENSATING_CONTROL',
  'RISK_ACCEPTANCE',
  'IMMEDIATE_PATCH',
  'STAGED_PATCH',
  'SEGMENTATION_FIRST',
  'MONITOR_ONLY',
]);
export type SimulationStrategy = z.infer<typeof simulationStrategySchema>;

const simulationModelStrategySchema = z.enum([
  'STANDARD_PATCH',
  'ACCELERATED_PATCH',
  'NETWORK_ISOLATION',
  'CONTROL_HARDENING',
  'PATCH_AND_ISOLATE',
]);
type SimulationModelStrategy = z.infer<typeof simulationModelStrategySchema>;

const simulationModelStrategies: Readonly<Record<SimulationStrategy, SimulationModelStrategy>> = {
  ACCELERATED_PATCH: 'ACCELERATED_PATCH',
  ISOLATE_THEN_PATCH: 'PATCH_AND_ISOLATE',
  COMPENSATING_CONTROL: 'CONTROL_HARDENING',
  // STANDARD_PATCH is the baseline profile, so the selected outcome equals the baseline.
  RISK_ACCEPTANCE: 'STANDARD_PATCH',
  IMMEDIATE_PATCH: 'PATCH_AND_ISOLATE',
  STAGED_PATCH: 'ACCELERATED_PATCH',
  SEGMENTATION_FIRST: 'NETWORK_ISOLATION',
  MONITOR_ONLY: 'STANDARD_PATCH',
};

export const simulationInputSchema = z.object({
  vulnerabilityId: cveIdSchema.optional(),
  priority: z.number().min(0).max(100),
  patchDelayDays: z.number().int().min(0).max(365),
  internetExposure: z.boolean(),
  businessCriticality: z.number().int().min(1).max(5),
  controls: z.array(controlSchema).max(30).default([]),
  strategy: simulationStrategySchema,
  affectedSystems: z.array(z.string().trim().min(1).max(160)).max(500).default([]),
});
export type SimulationInput = z.infer<typeof simulationInputSchema>;

const trajectoryPointSchema = z.object({
  day: z.number().int().nonnegative(),
  dailyExposure: z.number().nonnegative(),
  accumulatedExposure: z.number().nonnegative(),
});

const simulatedBusinessImpactSchema = z.enum(['LOW', 'MODERATE', 'HIGH', 'SEVERE']);

// One modeled outcome (the baseline or the selected strategy) with its own per-day values.
const simulationOutcomeSchema = z.object({
  modelStrategy: simulationModelStrategySchema,
  estimatedRemediationDays: z.number().int().nonnegative(),
  accumulatedExposure: z.number().nonnegative(),
  simulatedBusinessImpact: simulatedBusinessImpactSchema,
  trajectory: z.array(trajectoryPointSchema),
});
type SimulationOutcome = z.infer<typeof simulationOutcomeSchema>;

export const simulationResultSchema = z.object({
  label: z.literal('Hypothetical simulation — not exploitation evidence.'),
  strategy: simulationStrategySchema,
  affectedSystems: z.array(z.string()),
  // The top-level outcome fields describe the selected strategy (same values as `selected`).
  simulatedBusinessImpact: simulatedBusinessImpactSchema,
  exposureTrajectory: z.array(trajectoryPointSchema),
  estimatedRemediationDays: z.number().int().nonnegative(),
  accumulatedExposure: z.number().nonnegative(),
  // (baseline - selected) / baseline x 100 over accumulated exposure, clamped to [0, 100].
  // It is 0 when the selected strategy is not better than the baseline.
  reductionPercent: z.number().min(0).max(100),
  baseline: simulationOutcomeSchema,
  selected: simulationOutcomeSchema,
  // Kept for existing clients: the selected strategy as the alternative to the baseline delay.
  alternative: z.object({
    strategy: simulationStrategySchema,
    estimatedRemediationDays: z.number().int().nonnegative(),
    accumulatedExposure: z.number().nonnegative(),
    improvementPercent: z.number().min(0).max(100),
  }),
});
export type SimulationResult = z.infer<typeof simulationResultSchema>;

function simulationSystems(input: SimulationInput): string[] {
  return input.affectedSystems.length > 0 ? input.affectedSystems : ['No local asset assigned'];
}

// Same horizon as the shared model when no explicit horizon is given.
function simulationHorizonDays(patchDelayDays: number): number {
  return Math.min(400, Math.max(30, patchDelayDays + 7));
}

// (baseline - selected) / baseline x 100 over accumulated exposure, clamped to [0, 100].
function simulationReductionPercent(baselineExposure: number, selectedExposure: number): number {
  if (!(baselineExposure > 0)) return 0;
  const percent = Number((((baselineExposure - selectedExposure) / baselineExposure) * 100).toFixed(2));
  return Math.min(100, Math.max(0, percent));
}

function assembleSimulation(
  input: SimulationInput,
  affectedSystems: string[],
  baseline: SimulationOutcome,
  selected: SimulationOutcome,
): SimulationResult {
  const reductionPercent = simulationReductionPercent(baseline.accumulatedExposure, selected.accumulatedExposure);
  return {
    label: 'Hypothetical simulation — not exploitation evidence.',
    strategy: input.strategy,
    affectedSystems,
    simulatedBusinessImpact: selected.simulatedBusinessImpact,
    exposureTrajectory: selected.trajectory,
    estimatedRemediationDays: selected.estimatedRemediationDays,
    accumulatedExposure: selected.accumulatedExposure,
    reductionPercent,
    baseline,
    selected,
    alternative: {
      strategy: input.strategy,
      estimatedRemediationDays: selected.estimatedRemediationDays,
      accumulatedExposure: selected.accumulatedExposure,
      improvementPercent: reductionPercent,
    },
  };
}

// Rounds exactly like the shared model so both server paths return identical values.
function roundModelValue(value: number, places = 4): number {
  const multiplier = 10 ** places;
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

// Local copy of the shared model profiles (packages/shared/src/simulation.ts). It runs only when
// the shared function is missing or its contract changes; a test keeps both paths identical.
function compatibilityProfile(
  strategy: SimulationModelStrategy,
  patchDelayDays: number,
  baseExposure: number,
  strongestControl: number,
): { remediationDays: number; exposureMultiplier: number; effectiveControl: number } {
  switch (strategy) {
    case 'ACCELERATED_PATCH':
      return { remediationDays: Math.ceil(patchDelayDays * 0.5), exposureMultiplier: baseExposure, effectiveControl: strongestControl };
    case 'NETWORK_ISOLATION':
      return { remediationDays: Math.ceil(patchDelayDays * 0.75), exposureMultiplier: baseExposure * 0.25, effectiveControl: strongestControl };
    case 'CONTROL_HARDENING':
      return { remediationDays: patchDelayDays, exposureMultiplier: baseExposure, effectiveControl: Math.max(strongestControl, Math.min(0.95, strongestControl + 0.3)) };
    case 'PATCH_AND_ISOLATE':
      return {
        remediationDays: Math.min(3, Math.ceil(patchDelayDays * 0.25)),
        exposureMultiplier: baseExposure * 0.2,
        effectiveControl: Math.max(strongestControl, Math.min(0.95, strongestControl + 0.15)),
      };
    case 'STANDARD_PATCH':
      return { remediationDays: patchDelayDays, exposureMultiplier: baseExposure, effectiveControl: strongestControl };
  }
}

function compatibilityOutcome(
  input: SimulationInput,
  strategy: SimulationModelStrategy,
  systemCount: number,
  horizonDays: number,
): SimulationOutcome {
  const baseExposure = input.internetExposure ? 1 : 0.15;
  const strongestControl = input.controls.reduce((maximum, control) => Math.max(maximum, control.effectiveness), 0);
  const profile = compatibilityProfile(strategy, input.patchDelayDays, baseExposure, strongestControl);
  const controlModifier = 1 - profile.effectiveControl;
  const trajectory: SimulationOutcome['trajectory'] = [];
  let cumulativeExposure = 0;
  for (let day = 1; day <= horizonDays; day += 1) {
    const unpatchedModifier = day <= profile.remediationDays ? 1 : 0;
    const dailyExposure = input.priority * profile.exposureMultiplier * controlModifier * unpatchedModifier * systemCount;
    cumulativeExposure += dailyExposure;
    trajectory.push({
      day,
      dailyExposure: roundModelValue(dailyExposure),
      accumulatedExposure: roundModelValue(cumulativeExposure),
    });
  }
  const impactScore = roundModelValue(
    Math.min(100, (cumulativeExposure / Math.max(1, 100 * systemCount * horizonDays)) * 100 * (input.businessCriticality / 5)),
    2,
  );
  return {
    modelStrategy: strategy,
    estimatedRemediationDays: profile.remediationDays,
    accumulatedExposure: roundModelValue(cumulativeExposure),
    // The shared model's MINIMAL tier is reported as LOW.
    simulatedBusinessImpact: impactScore >= 70 ? 'SEVERE' : impactScore >= 45 ? 'HIGH' : impactScore >= 20 ? 'MODERATE' : 'LOW',
    trajectory,
  };
}

/** Fallback model with the same strategy mapping and arithmetic as the shared-backed path. */
export function compatibilitySimulation(unparsedInput: SimulationInput): SimulationResult {
  const input = simulationInputSchema.parse(unparsedInput);
  const systems = simulationSystems(input);
  const horizonDays = simulationHorizonDays(input.patchDelayDays);
  const modelStrategy = simulationModelStrategies[input.strategy];
  const baseline = compatibilityOutcome(input, 'STANDARD_PATCH', systems.length, horizonDays);
  const selected = modelStrategy === 'STANDARD_PATCH'
    ? baseline
    : compatibilityOutcome(input, modelStrategy, systems.length, horizonDays);
  return assembleSimulation(input, systems, baseline, selected);
}

const sharedSimulationOutcomeSchema = z.object({
  strategy: simulationModelStrategySchema,
  estimatedRemediationDays: z.number().int().nonnegative(),
  accumulatedExposure: z.number().nonnegative(),
  impactTier: z.enum(['MINIMAL', 'LOW', 'MODERATE', 'HIGH', 'SEVERE']),
  trajectory: z.array(z.object({
    day: z.number().int().nonnegative(),
    dailyExposure: z.number().nonnegative(),
    cumulativeExposure: z.number().nonnegative(),
  }).passthrough()),
}).passthrough();

const sharedSimulationResultSchema = z.object({
  affectedSystems: z.array(z.object({ name: z.string() }).passthrough()),
  baseline: sharedSimulationOutcomeSchema,
  alternative: sharedSimulationOutcomeSchema,
}).passthrough();

function fromSharedOutcome(outcome: z.infer<typeof sharedSimulationOutcomeSchema>): SimulationOutcome {
  return {
    modelStrategy: outcome.strategy,
    estimatedRemediationDays: outcome.estimatedRemediationDays,
    accumulatedExposure: outcome.accumulatedExposure,
    simulatedBusinessImpact: outcome.impactTier === 'MINIMAL' ? 'LOW' : outcome.impactTier,
    trajectory: outcome.trajectory.map((point) => ({
      day: point.day,
      dailyExposure: point.dailyExposure,
      accumulatedExposure: point.cumulativeExposure,
    })),
  };
}

export function runSimulation(unparsedInput: SimulationInput): SimulationResult {
  const input = simulationInputSchema.parse(unparsedInput);
  const modelStrategy = simulationModelStrategies[input.strategy];
  const sharedFunction = candidateFunction(['simulateOutbreak', 'runSimulation', 'simulateExposure']);
  if (sharedFunction) {
    try {
      const systemNames = simulationSystems(input);
      const sharedResult = sharedSimulationResultSchema.safeParse(sharedFunction({
        vulnerabilityId: input.vulnerabilityId ?? 'CVE-2000-0000',
        environment: 'LOCAL_RECORDS',
        priority: input.priority,
        patchDelayDays: input.patchDelayDays,
        exposure: input.internetExposure ? 'INTERNET' : 'INTERNAL',
        businessCriticality: input.businessCriticality,
        compensatingControls: input.controls.map((control, index) => ({
          id: `simulation-control-${index + 1}`,
          name: control.name,
          kind: 'OTHER',
          ...(control.notes ? { description: control.notes } : {}),
          effectiveness: control.effectiveness,
          active: true,
        })),
        // The shared model always returns its STANDARD_PATCH baseline plus one alternative, and it
        // swaps a STANDARD_PATCH request for ACCELERATED_PATCH. Risk acceptance therefore ignores
        // that alternative and uses the baseline as its selected outcome.
        remediationStrategy: modelStrategy,
        affectedSystems: systemNames.map((name, index) => ({ id: `system-${index + 1}`, name })),
      }));
      if (
        sharedResult.success
        && sharedResult.data.baseline.strategy === 'STANDARD_PATCH'
        && (modelStrategy === 'STANDARD_PATCH' || sharedResult.data.alternative.strategy === modelStrategy)
      ) {
        const baseline = fromSharedOutcome(sharedResult.data.baseline);
        const selected = modelStrategy === 'STANDARD_PATCH' ? baseline : fromSharedOutcome(sharedResult.data.alternative);
        return simulationResultSchema.parse(assembleSimulation(
          input,
          sharedResult.data.affectedSystems.map((system) => system.name),
          baseline,
          selected,
        ));
      }
    } catch {
      // A shared contract mismatch falls through to the validated compatibility path.
    }
  }
  return simulationResultSchema.parse(compatibilitySimulation(input));
}

export function severityForCvss(cvss: number | null): Severity {
  if (cvss === null) return 'UNKNOWN';
  if (cvss === 0) return 'NONE';
  if (cvss < 4) return 'LOW';
  if (cvss < 7) return 'MEDIUM';
  if (cvss < 9) return 'HIGH';
  return 'CRITICAL';
}
