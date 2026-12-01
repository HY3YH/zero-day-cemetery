import type { SimulationInput, SimulationResult, SimulationStrategy } from '../types';

// Browser fallback for POST /api/simulations. It mirrors the server model so each simulator
// option has one meaning in API mode and in the browser (see simulationStrategySchema in
// packages/server/src/domain.ts and the strategy profiles in packages/shared/src/simulation.ts):
// - Baseline: standard patching after the entered patch delay (shared profile STANDARD_PATCH).
// - Selected strategy -> shared profile:
//     ACCELERATED_PATCH    "Accelerated patch"    -> ACCELERATED_PATCH: patch in half the delay.
//     ISOLATE_THEN_PATCH   "Isolate, then patch"  -> PATCH_AND_ISOLATE: cut exposure and strengthen
//                                                  controls now, patch within at most 3 days.
//     COMPENSATING_CONTROL "Compensating control" -> CONTROL_HARDENING: stronger control, same delay.
//     RISK_ACCEPTANCE      "Risk acceptance"      -> no change: the selected outcome is the baseline.
// - reductionPercent = (baseline - selected) / baseline x 100 over accumulated exposure, clamped
//   to [0, 100].
// The scenario is translated exactly like the request apiClient.simulate sends: fixed scenario
// priority 82, any internet exposure above 0% counts as internet-facing, one compensating control
// at the entered effectiveness, and N synthetic systems. Pure arithmetic: no randomness, clock,
// network, or scanning.

/** Simulator options in display order. */
export const SIMULATION_STRATEGIES = [
  'ACCELERATED_PATCH',
  'ISOLATE_THEN_PATCH',
  'COMPENSATING_CONTROL',
  'RISK_ACCEPTANCE',
] as const satisfies readonly SimulationStrategy[];

export const STRATEGY_LABELS: Readonly<Record<SimulationStrategy, string>> = {
  ACCELERATED_PATCH: 'Accelerated patch',
  ISOLATE_THEN_PATCH: 'Isolate, then patch',
  COMPENSATING_CONTROL: 'Compensating control',
  RISK_ACCEPTANCE: 'Risk acceptance',
};

/** One plain-language sentence per option; each matches the profile arithmetic below. */
export const STRATEGY_SUMMARIES: Readonly<Record<SimulationStrategy, string>> = {
  ACCELERATED_PATCH: 'Shortens the patch window to half the entered delay, rounded up. Daily modeled exposure matches the baseline until the patch is applied.',
  ISOLATE_THEN_PATCH: 'Restricts network access first, then patches within a quarter of the delay (3 days at most). The model cuts daily exposure to 20% and adds 15 points of control effectiveness, up to 95%.',
  COMPENSATING_CONTROL: 'Keeps the entered patch delay and adds a stronger compensating control: 30 more points of control effectiveness, up to 95%. Remediation time does not change.',
  RISK_ACCEPTANCE: 'Accepts the risk and keeps the baseline plan: standard patching after the entered delay. It does not reduce modeled exposure, so both chart lines match.',
};

type ModelProfile = 'STANDARD_PATCH' | 'ACCELERATED_PATCH' | 'CONTROL_HARDENING' | 'PATCH_AND_ISOLATE';

const MODEL_PROFILES: Readonly<Record<SimulationStrategy, ModelProfile>> = {
  ACCELERATED_PATCH: 'ACCELERATED_PATCH',
  ISOLATE_THEN_PATCH: 'PATCH_AND_ISOLATE',
  COMPENSATING_CONTROL: 'CONTROL_HARDENING',
  // STANDARD_PATCH is the baseline profile, so the selected outcome equals the baseline.
  RISK_ACCEPTANCE: 'STANDARD_PATCH',
};

// The same fixed scenario priority that apiClient.simulate sends to the API.
const SCENARIO_PRIORITY = 82;

interface Scenario {
  priority: number;
  patchDelayDays: number;
  baseExposure: number;
  businessCriticality: number;
  strongestControl: number;
  systemCount: number;
  horizonDays: number;
}

interface Outcome {
  remediationDays: number;
  accumulatedExposure: number;
  impactTier: SimulationResult['impactTier'];
  dailyExposure: number[];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

// Rounds exactly like the shared model so the fallback reports the API's values.
function round(value: number, places = 4) {
  const multiplier = 10 ** places;
  return Math.round((value + Number.EPSILON) * multiplier) / multiplier;
}

function profileFor(profile: ModelProfile, scenario: Scenario): { remediationDays: number; exposureMultiplier: number; effectiveControl: number } {
  const { patchDelayDays, baseExposure, strongestControl } = scenario;
  switch (profile) {
    case 'ACCELERATED_PATCH':
      return { remediationDays: Math.ceil(patchDelayDays * 0.5), exposureMultiplier: baseExposure, effectiveControl: strongestControl };
    case 'PATCH_AND_ISOLATE':
      return {
        remediationDays: Math.min(3, Math.ceil(patchDelayDays * 0.25)),
        exposureMultiplier: baseExposure * 0.2,
        effectiveControl: Math.max(strongestControl, Math.min(0.95, strongestControl + 0.15)),
      };
    case 'CONTROL_HARDENING':
      return { remediationDays: patchDelayDays, exposureMultiplier: baseExposure, effectiveControl: Math.max(strongestControl, Math.min(0.95, strongestControl + 0.3)) };
    case 'STANDARD_PATCH':
      return { remediationDays: patchDelayDays, exposureMultiplier: baseExposure, effectiveControl: strongestControl };
  }
}

function modelOutcome(profileName: ModelProfile, scenario: Scenario): Outcome {
  const profile = profileFor(profileName, scenario);
  const controlModifier = 1 - profile.effectiveControl;
  const dailyExposure: number[] = [];
  let cumulativeExposure = 0;
  for (let day = 1; day <= scenario.horizonDays; day += 1) {
    const unpatchedModifier = day <= profile.remediationDays ? 1 : 0;
    const exposure = scenario.priority * profile.exposureMultiplier * controlModifier * unpatchedModifier * scenario.systemCount;
    cumulativeExposure += exposure;
    dailyExposure.push(round(exposure));
  }
  const maximumWindowExposure = Math.max(1, 100 * scenario.systemCount * scenario.horizonDays);
  const impactScore = round(Math.min(100, (cumulativeExposure / maximumWindowExposure) * 100 * (scenario.businessCriticality / 5)), 2);
  return {
    remediationDays: profile.remediationDays,
    accumulatedExposure: round(cumulativeExposure),
    // The shared model's MINIMAL tier is reported as LOW, as the API does.
    impactTier: impactScore >= 70 ? 'SEVERE' : impactScore >= 45 ? 'HIGH' : impactScore >= 20 ? 'MODERATE' : 'LOW',
    dailyExposure,
  };
}

function reductionPercent(baselineExposure: number, selectedExposure: number) {
  if (!(baselineExposure > 0)) return 0;
  const percent = Number((((baselineExposure - selectedExposure) / baselineExposure) * 100).toFixed(2));
  return Math.min(100, Math.max(0, percent));
}

export function deterministicSimulation(rawInput: SimulationInput): SimulationResult {
  const patchDelayDays = Math.round(clamp(rawInput.patchDelayDays, 1, 90));
  const scenario: Scenario = {
    priority: SCENARIO_PRIORITY,
    patchDelayDays,
    baseExposure: clamp(rawInput.internetExposure, 0, 1) > 0 ? 1 : 0.15,
    businessCriticality: Math.round(clamp(rawInput.businessCriticality, 1, 5)),
    strongestControl: clamp(rawInput.controlEffectiveness, 0, 1),
    systemCount: Math.round(clamp(rawInput.systemCount, 1, 500)),
    horizonDays: Math.min(400, Math.max(30, patchDelayDays + 7)),
  };
  const strategy = rawInput.strategy;
  const profile = MODEL_PROFILES[strategy];
  const baseline = modelOutcome('STANDARD_PATCH', scenario);
  const selected = profile === 'STANDARD_PATCH' ? baseline : modelOutcome(profile, scenario);

  return {
    label: 'Hypothetical simulation — not exploitation evidence.',
    strategy,
    affectedSystems: scenario.systemCount,
    impactTier: selected.impactTier,
    estimatedRemediationDays: selected.remediationDays,
    baselineRemediationDays: baseline.remediationDays,
    accumulatedBaseline: baseline.accumulatedExposure,
    accumulatedStrategy: selected.accumulatedExposure,
    reductionPercent: reductionPercent(baseline.accumulatedExposure, selected.accumulatedExposure),
    trajectory: baseline.dailyExposure.map((baselineExposure, index) => ({
      day: index + 1,
      baselineExposure,
      strategyExposure: selected.dailyExposure[index] ?? 0,
    })),
    dataMode: 'synthetic',
  };
}
