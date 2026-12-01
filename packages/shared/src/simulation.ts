import { z } from "zod";

import { CveIdSchema } from "./cve.js";
import {
  BoundedIdentifierSchema,
  CompensatingControlSchema,
  ExposureLevelSchema,
} from "./schemas.js";

export const HYPOTHETICAL_SIMULATION_LABEL =
  "Hypothetical simulation — not exploitation evidence." as const;

export const SIMULATION_ENVIRONMENTS = ["LOCAL_RECORDS", "SYNTHETIC"] as const;
export const SimulationEnvironmentSchema = z.enum(SIMULATION_ENVIRONMENTS);
export type SimulationEnvironment = z.infer<typeof SimulationEnvironmentSchema>;

export const REMEDIATION_STRATEGIES = [
  "STANDARD_PATCH",
  "ACCELERATED_PATCH",
  "NETWORK_ISOLATION",
  "CONTROL_HARDENING",
  "PATCH_AND_ISOLATE",
] as const;
export const RemediationStrategySchema = z.enum(REMEDIATION_STRATEGIES);
export type RemediationStrategy = z.infer<typeof RemediationStrategySchema>;

export const SimulationAffectedSystemSchema = z
  .object({
    id: BoundedIdentifierSchema,
    name: z.string().min(1).max(200),
  })
  .strict();
export type SimulationAffectedSystem = z.infer<typeof SimulationAffectedSystemSchema>;

export const OutbreakSimulationInputSchema = z
  .object({
    vulnerabilityId: CveIdSchema,
    environment: SimulationEnvironmentSchema.default("LOCAL_RECORDS"),
    priority: z.number().finite().min(0).max(100),
    patchDelayDays: z.number().int().min(0).max(365),
    exposure: ExposureLevelSchema,
    businessCriticality: z.number().int().min(1).max(5),
    compensatingControls: z.array(CompensatingControlSchema).max(50).default([]),
    remediationStrategy: RemediationStrategySchema,
    affectedSystems: z.array(SimulationAffectedSystemSchema).min(1).max(500),
    horizonDays: z.number().int().min(1).max(400).optional(),
  })
  .strict();
export type OutbreakSimulationInput = z.input<typeof OutbreakSimulationInputSchema>;

export const ExposureTrajectoryPointSchema = z
  .object({
    day: z.number().int().nonnegative(),
    remediationState: z.enum(["UNPATCHED", "REMEDIATED"]),
    dailyExposure: z.number().finite().nonnegative(),
    cumulativeExposure: z.number().finite().nonnegative(),
  })
  .strict();
export type ExposureTrajectoryPoint = z.infer<typeof ExposureTrajectoryPointSchema>;

export const SIMULATED_IMPACT_TIERS = ["MINIMAL", "LOW", "MODERATE", "HIGH", "SEVERE"] as const;
export const SimulatedImpactTierSchema = z.enum(SIMULATED_IMPACT_TIERS);
export type SimulatedImpactTier = z.infer<typeof SimulatedImpactTierSchema>;

export const SimulationOutcomeSchema = z
  .object({
    name: z.enum(["BASELINE", "ALTERNATIVE"]),
    strategy: RemediationStrategySchema,
    estimatedRemediationDays: z.number().int().min(0).max(365),
    exposureModifier: z.number().finite().min(0).max(1),
    controlModifier: z.number().finite().min(0).max(1),
    accumulatedExposure: z.number().finite().nonnegative(),
    impactScore: z.number().finite().min(0).max(100),
    impactTier: SimulatedImpactTierSchema,
    impactDescription: z.string().min(1).max(1_000),
    trajectory: z.array(ExposureTrajectoryPointSchema).min(1).max(400),
  })
  .strict();
export type SimulationOutcome = z.infer<typeof SimulationOutcomeSchema>;

export const OutbreakSimulationResultSchema = z
  .object({
    label: z.literal(HYPOTHETICAL_SIMULATION_LABEL),
    vulnerabilityId: CveIdSchema,
    environment: SimulationEnvironmentSchema,
    affectedSystems: z.array(SimulationAffectedSystemSchema).min(1).max(500),
    baseline: SimulationOutcomeSchema,
    alternative: SimulationOutcomeSchema,
    comparison: z
      .object({
        exposureReduction: z.number().finite().nonnegative(),
        exposureReductionPercent: z.number().finite().min(0).max(100),
        remediationDaysSaved: z.number().int(),
        summary: z.string().min(1).max(1_000),
      })
      .strict(),
  })
  .strict();
export type OutbreakSimulationResult = z.infer<typeof OutbreakSimulationResultSchema>;

interface StrategyProfile {
  readonly strategy: RemediationStrategy;
  readonly remediationDays: number;
  readonly exposureMultiplier: number;
  readonly effectiveControl: number;
}

function round(value: number, places = 4): number {
  const multiplier = 10 ** places;
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

function exposureModifier(exposure: z.infer<typeof ExposureLevelSchema>): number {
  if (exposure === "INTERNET") return 1;
  if (exposure === "LIMITED") return 0.5;
  return 0.15;
}

function strategyProfile(
  strategy: RemediationStrategy,
  patchDelayDays: number,
  baseExposure: number,
  strongestControl: number,
): StrategyProfile {
  if (strategy === "ACCELERATED_PATCH") {
    return {
      strategy,
      remediationDays: Math.ceil(patchDelayDays * 0.5),
      exposureMultiplier: baseExposure,
      effectiveControl: strongestControl,
    };
  }
  if (strategy === "NETWORK_ISOLATION") {
    return {
      strategy,
      remediationDays: Math.ceil(patchDelayDays * 0.75),
      exposureMultiplier: baseExposure * 0.25,
      effectiveControl: strongestControl,
    };
  }
  if (strategy === "CONTROL_HARDENING") {
    return {
      strategy,
      remediationDays: patchDelayDays,
      exposureMultiplier: baseExposure,
      effectiveControl: Math.max(strongestControl, Math.min(0.95, strongestControl + 0.3)),
    };
  }
  if (strategy === "PATCH_AND_ISOLATE") {
    return {
      strategy,
      remediationDays: Math.min(3, Math.ceil(patchDelayDays * 0.25)),
      exposureMultiplier: baseExposure * 0.2,
      effectiveControl: Math.max(strongestControl, Math.min(0.95, strongestControl + 0.15)),
    };
  }
  return {
    strategy,
    remediationDays: patchDelayDays,
    exposureMultiplier: baseExposure,
    effectiveControl: strongestControl,
  };
}

function impactTier(score: number): SimulatedImpactTier {
  if (score >= 70) return "SEVERE";
  if (score >= 45) return "HIGH";
  if (score >= 20) return "MODERATE";
  if (score >= 5) return "LOW";
  return "MINIMAL";
}

function buildOutcome(
  name: "BASELINE" | "ALTERNATIVE",
  profile: StrategyProfile,
  priority: number,
  criticality: number,
  affectedSystemCount: number,
  horizonDays: number,
): SimulationOutcome {
  const controlModifier = 1 - profile.effectiveControl;
  const trajectory: ExposureTrajectoryPoint[] = [];
  let cumulativeExposure = 0;

  for (let day = 1; day <= horizonDays; day += 1) {
    const unpatchedModifier = day <= profile.remediationDays ? 1 : 0;
    const dailyExposure =
      priority * profile.exposureMultiplier * controlModifier * unpatchedModifier * affectedSystemCount;
    cumulativeExposure += dailyExposure;
    trajectory.push({
      day,
      remediationState: unpatchedModifier === 1 ? "UNPATCHED" : "REMEDIATED",
      dailyExposure: round(dailyExposure),
      cumulativeExposure: round(cumulativeExposure),
    });
  }

  const maximumWindowExposure = Math.max(1, 100 * affectedSystemCount * horizonDays);
  const impactScore = round(
    Math.min(100, (cumulativeExposure / maximumWindowExposure) * 100 * (criticality / 5)),
    2,
  );
  const tier = impactTier(impactScore);

  return {
    name,
    strategy: profile.strategy,
    estimatedRemediationDays: profile.remediationDays,
    exposureModifier: round(profile.exposureMultiplier, 6),
    controlModifier: round(controlModifier, 6),
    accumulatedExposure: round(cumulativeExposure),
    impactScore,
    impactTier: tier,
    impactDescription: `${tier} simulated business-impact tier from accumulated exposure; this is not a compromise or incident prediction.`,
    trajectory,
  };
}

/**
 * Runs a local, deterministic exposure model. It does not scan systems, model
 * exploit execution, or generate compromise probabilities.
 */
export function simulateOutbreak(input: OutbreakSimulationInput): OutbreakSimulationResult {
  const value = OutbreakSimulationInputSchema.parse(input);
  const activeControls = value.compensatingControls.filter((control) => control.active);
  const strongestControl = activeControls.length > 0
    ? Math.max(...activeControls.map((control) => control.effectiveness))
    : 0;
  const baseExposure = exposureModifier(value.exposure);
  const horizonDays = value.horizonDays ?? Math.min(400, Math.max(30, value.patchDelayDays + 7));
  const selectedAlternative = value.remediationStrategy === "STANDARD_PATCH"
    ? "ACCELERATED_PATCH"
    : value.remediationStrategy;

  const baseline = buildOutcome(
    "BASELINE",
    strategyProfile("STANDARD_PATCH", value.patchDelayDays, baseExposure, strongestControl),
    value.priority,
    value.businessCriticality,
    value.affectedSystems.length,
    horizonDays,
  );
  const alternative = buildOutcome(
    "ALTERNATIVE",
    strategyProfile(selectedAlternative, value.patchDelayDays, baseExposure, strongestControl),
    value.priority,
    value.businessCriticality,
    value.affectedSystems.length,
    horizonDays,
  );

  const exposureReduction = round(
    Math.max(0, baseline.accumulatedExposure - alternative.accumulatedExposure),
  );
  const exposureReductionPercent = baseline.accumulatedExposure === 0
    ? 0
    : round((exposureReduction / baseline.accumulatedExposure) * 100, 2);
  const remediationDaysSaved =
    baseline.estimatedRemediationDays - alternative.estimatedRemediationDays;

  return OutbreakSimulationResultSchema.parse({
    label: HYPOTHETICAL_SIMULATION_LABEL,
    vulnerabilityId: value.vulnerabilityId,
    environment: value.environment,
    affectedSystems: value.affectedSystems,
    baseline,
    alternative,
    comparison: {
      exposureReduction,
      exposureReductionPercent,
      remediationDaysSaved,
      summary: `${selectedAlternative} reduces modeled exposure by ${exposureReductionPercent}% and changes estimated remediation time by ${remediationDaysSaved} day(s).`,
    },
  });
}
