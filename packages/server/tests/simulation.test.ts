import type { FastifyInstance } from 'fastify';
import * as sharedModule from '@zdc/shared';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { buildApp } from '../src/app.js';
import type { ServerConfig } from '../src/config.js';
import { openDatabase } from '../src/db/database.js';
import { Repository } from '../src/db/repository.js';
import {
  compatibilitySimulation,
  runSimulation,
  simulationStrategySchema,
  type SimulationInput,
  type SimulationResult,
  type SimulationStrategy,
} from '../src/domain.js';

// Wrap the real shared model in a pass-through spy so tests can see which profile each strategy
// requests and confirm that the server uses the shared output.
vi.mock('@zdc/shared', async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  // domain.ts probes for a default export; the real barrel has none.
  return { ...original, default: undefined, simulateOutbreak: vi.fn(original.simulateOutbreak as (input: unknown) => unknown) };
});

interface SharedOutcome {
  strategy: string;
  estimatedRemediationDays: number;
  accumulatedExposure: number;
  trajectory: Array<{ day: number; dailyExposure: number }>;
}
type SharedSimulate = (input: unknown) => { baseline: SharedOutcome; alternative: SharedOutcome };

const sharedSpy = (sharedModule as Record<string, unknown>).simulateOutbreak as Mock<SharedSimulate>;
const realSharedSimulate = async () =>
  (await vi.importActual<Record<string, unknown>>('@zdc/shared')).simulateOutbreak as SharedSimulate;

const LABEL = 'Hypothetical simulation — not exploitation evidence.';
const ALL_STRATEGIES = simulationStrategySchema.options;
const MODEL_PROFILE: Record<SimulationStrategy, string> = {
  ACCELERATED_PATCH: 'ACCELERATED_PATCH',
  ISOLATE_THEN_PATCH: 'PATCH_AND_ISOLATE',
  COMPENSATING_CONTROL: 'CONTROL_HARDENING',
  RISK_ACCEPTANCE: 'STANDARD_PATCH',
  IMMEDIATE_PATCH: 'PATCH_AND_ISOLATE',
  STAGED_PATCH: 'ACCELERATED_PATCH',
  SEGMENTATION_FIRST: 'NETWORK_ISOLATION',
  MONITOR_ONLY: 'STANDARD_PATCH',
};

// The request body the web simulator sends for its default inputs: 21-day patch delay, 75%
// internet exposure (sent as internet-facing), criticality 5, 35% controls, 24 systems.
const DEFAULT_WEB_INPUT = {
  priority: 82,
  patchDelayDays: 21,
  internetExposure: true,
  businessCriticality: 5,
  controls: [{ name: 'Scenario compensating control', effectiveness: 0.35, notes: 'Synthetic simulation input only.' }],
  affectedSystems: Array.from({ length: 24 }, (_, index) => `Synthetic modeled system ${index + 1}`),
};

function simulationInput(strategy: SimulationStrategy, overrides: Partial<SimulationInput> = {}): SimulationInput {
  return { ...DEFAULT_WEB_INPUT, strategy, ...overrides };
}

// Edge and typical scenarios used by the invariant tests.
const VARIANTS: ReadonlyArray<Partial<SimulationInput>> = [
  {},
  { patchDelayDays: 0 },
  { patchDelayDays: 1 },
  { patchDelayDays: 90 },
  { patchDelayDays: 365 },
  { internetExposure: false },
  { controls: [] },
  { controls: [{ name: 'Strong control', effectiveness: 0.95 }] },
  { controls: [{ name: 'Complete control', effectiveness: 1 }] },
  { priority: 0 },
  { businessCriticality: 1, affectedSystems: [] },
];

function expectedReduction(result: SimulationResult): number {
  const baseline = result.baseline.accumulatedExposure;
  const selected = result.selected.accumulatedExposure;
  if (baseline <= 0) return 0;
  return Math.min(100, Math.max(0, Number((((baseline - selected) / baseline) * 100).toFixed(2))));
}

describe('simulation strategy semantics', () => {
  it('maps every accepted strategy onto one shared model profile against a standard-patch baseline', () => {
    for (const strategy of ALL_STRATEGIES) {
      sharedSpy.mockClear();
      const result = runSimulation(simulationInput(strategy));
      expect(sharedSpy).toHaveBeenCalledTimes(1);
      expect(sharedSpy.mock.calls[0]?.[0]).toMatchObject({ remediationStrategy: MODEL_PROFILE[strategy] });
      expect(result.label).toBe(LABEL);
      expect(result.strategy).toBe(strategy);
      expect(result.baseline.modelStrategy).toBe('STANDARD_PATCH');
      expect(result.baseline.estimatedRemediationDays).toBe(21);
      expect(result.selected.modelStrategy).toBe(MODEL_PROFILE[strategy]);
    }
  });

  it('uses the shared model output when it is available', async () => {
    const real = await realSharedSimulate();
    sharedSpy.mockImplementationOnce((input) => {
      const result = real(input);
      return { ...result, alternative: { ...result.alternative, accumulatedExposure: result.alternative.accumulatedExposure + 1 } };
    });
    const marked = runSimulation(simulationInput('ACCELERATED_PATCH'));
    expect(marked.selected.accumulatedExposure).toBe(compatibilitySimulation(simulationInput('ACCELERATED_PATCH')).accumulatedExposure + 1);
  });

  it('returns the selected outcome of the real shared model, not a scaled baseline', async () => {
    const simulateOutbreak = await realSharedSimulate();
    const shared = simulateOutbreak({
      vulnerabilityId: 'CVE-2000-0000',
      environment: 'LOCAL_RECORDS',
      priority: 82,
      patchDelayDays: 21,
      exposure: 'INTERNET',
      businessCriticality: 5,
      compensatingControls: [{ id: 'simulation-control-1', name: 'Scenario compensating control', kind: 'OTHER', effectiveness: 0.35, active: true }],
      remediationStrategy: 'PATCH_AND_ISOLATE',
      affectedSystems: DEFAULT_WEB_INPUT.affectedSystems.map((name, index) => ({ id: `system-${index + 1}`, name })),
    }).alternative;
    const result = runSimulation(simulationInput('ISOLATE_THEN_PATCH'));

    expect(result.selected.estimatedRemediationDays).toBe(shared.estimatedRemediationDays);
    expect(result.selected.accumulatedExposure).toBe(shared.accumulatedExposure);
    expect(result.selected.trajectory.map((point) => [point.day, point.dailyExposure]))
      .toEqual(shared.trajectory.map((point) => [point.day, point.dailyExposure]));
  });

  it('returns the documented outcome for each web simulator option with the default inputs', () => {
    const outcomes = Object.fromEntries((['ACCELERATED_PATCH', 'ISOLATE_THEN_PATCH', 'COMPENSATING_CONTROL', 'RISK_ACCEPTANCE'] as const)
      .map((strategy) => {
        const result = runSimulation(simulationInput(strategy));
        return [strategy, [result.estimatedRemediationDays, result.baseline.estimatedRemediationDays, result.reductionPercent]];
      }));
    expect(outcomes).toEqual({
      ACCELERATED_PATCH: [11, 21, 47.62],
      ISOLATE_THEN_PATCH: [3, 21, 97.8],
      COMPENSATING_CONTROL: [21, 21, 46.15],
      RISK_ACCEPTANCE: [21, 21, 0],
    });
  });

  it('keeps risk acceptance identical to the baseline with a 0% reduction', () => {
    for (const strategy of ['RISK_ACCEPTANCE', 'MONITOR_ONLY'] as const) {
      for (const variant of VARIANTS) {
        const result = runSimulation(simulationInput(strategy, variant));
        expect(result.reductionPercent).toBe(0);
        expect(result.alternative.improvementPercent).toBe(0);
        expect(result.estimatedRemediationDays).toBe(result.baseline.estimatedRemediationDays);
        expect(result.estimatedRemediationDays).toBe(variant.patchDelayDays ?? 21);
        expect(result.accumulatedExposure).toBe(result.baseline.accumulatedExposure);
        expect(result.selected).toEqual(result.baseline);
        expect(result.exposureTrajectory).toEqual(result.baseline.trajectory);
      }
    }
  });

  it('finishes accelerated patching before the baseline delay', () => {
    for (const patchDelayDays of [2, 7, 21, 90, 365]) {
      const result = runSimulation(simulationInput('ACCELERATED_PATCH', { patchDelayDays }));
      expect(result.estimatedRemediationDays).toBeLessThan(result.baseline.estimatedRemediationDays);
      expect(result.estimatedRemediationDays).toBe(Math.ceil(patchDelayDays / 2));
      expect(result.reductionPercent).toBeGreaterThan(0);
    }
    // With a 1-day delay both outcomes round up to one day, so nothing is gained.
    const oneDay = runSimulation(simulationInput('ACCELERATED_PATCH', { patchDelayDays: 1 }));
    expect([oneDay.estimatedRemediationDays, oneDay.baseline.estimatedRemediationDays, oneDay.reductionPercent]).toEqual([1, 1, 0]);
  });

  it('keeps reductionPercent within [0, 100] and equal to the accumulated-exposure formula', () => {
    for (const strategy of ALL_STRATEGIES) {
      for (const variant of VARIANTS) {
        const result = runSimulation(simulationInput(strategy, variant));
        expect(result.reductionPercent).toBeGreaterThanOrEqual(0);
        expect(result.reductionPercent).toBeLessThanOrEqual(100);
        expect(result.reductionPercent).toBe(expectedReduction(result));
        expect(result.alternative.improvementPercent).toBe(result.reductionPercent);
        if (result.selected.accumulatedExposure >= result.baseline.accumulatedExposure) {
          expect(result.reductionPercent).toBe(0);
        }
      }
    }
  });

  it('reports per-day trajectories for the selected strategy and the baseline on the same days', () => {
    const result = runSimulation(simulationInput('ACCELERATED_PATCH'));
    const days = Array.from({ length: 30 }, (_, index) => index + 1);
    expect(result.baseline.trajectory.map((point) => point.day)).toEqual(days);
    expect(result.selected.trajectory.map((point) => point.day)).toEqual(days);
    expect(result.exposureTrajectory).toEqual(result.selected.trajectory);
    // Accelerated patching keeps the baseline's daily exposure until it patches on day 11.
    for (const [index, point] of result.selected.trajectory.entries()) {
      const baselinePoint = result.baseline.trajectory[index];
      expect(point.dailyExposure).toBe(point.day <= 11 ? baselinePoint?.dailyExposure : 0);
      expect(baselinePoint?.dailyExposure).toBe(point.day <= 21 ? 1_279.2 : 0);
    }
    expect(result.selected.trajectory.at(-1)?.accumulatedExposure).toBe(result.accumulatedExposure);
    expect(result.baseline.trajectory.at(-1)?.accumulatedExposure).toBe(result.baseline.accumulatedExposure);
  });

  it('is deterministic for identical input', () => {
    for (const strategy of ALL_STRATEGIES) {
      const first = runSimulation(simulationInput(strategy));
      const second = runSimulation(simulationInput(strategy));
      expect(second).toEqual(first);
      expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    }
  });

  it('keeps the compatibility model identical to the shared-backed model', () => {
    for (const strategy of ALL_STRATEGIES) {
      for (const variant of VARIANTS) {
        const input = simulationInput(strategy, variant);
        expect(compatibilitySimulation(input)).toEqual(runSimulation(input));
      }
    }
  });
});

const fixedNow = () => new Date('2026-01-02T03:04:05.000Z');
let idCounter = 0;
const createId = () => `00000000-0000-4000-8000-${(++idCounter).toString().padStart(12, '0')}`;

function config(): ServerConfig {
  return {
    nodeEnv: 'test',
    host: '127.0.0.1',
    port: 8787,
    databasePath: ':memory:',
    corsOrigins: ['http://localhost:5173'],
    liveFeedsAllowed: false,
    aiProvider: 'none',
    aiModel: 'fixture-model',
    logLevel: 'silent',
    bodyLimitBytes: 65_536,
    externalTimeoutMs: 500,
    externalResponseLimitBytes: 65_536,
  };
}

const apps: FastifyInstance[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map(async (app) => app.close()));
});

async function appForTest(): Promise<FastifyInstance> {
  const repository = new Repository(openDatabase(':memory:', fixedNow), { now: fixedNow, createId });
  const app = await buildApp({ config: config(), repository, now: fixedNow, createId, seedOnEmpty: false, logger: false });
  apps.push(app);
  return app;
}

async function postSimulation(app: FastifyInstance, strategy: string) {
  return app.inject({
    method: 'POST',
    url: '/api/simulations',
    headers: { 'content-type': 'application/json' },
    payload: { ...DEFAULT_WEB_INPUT, strategy },
  });
}

describe('POST /api/simulations', () => {
  it('labels every explicit and legacy strategy as a hypothetical simulation', async () => {
    const app = await appForTest();
    for (const strategy of ALL_STRATEGIES) {
      const response = await postSimulation(app, strategy);
      expect(response.statusCode).toBe(200);
      const body = response.json() as SimulationResult;
      expect(body.label).toBe(LABEL);
      expect(body.strategy).toBe(strategy);
      expect(body.reductionPercent).toBeGreaterThanOrEqual(0);
      expect(body.reductionPercent).toBeLessThanOrEqual(100);
    }
  });

  it('returns the selected and baseline outcomes, with 0% for risk acceptance', async () => {
    const app = await appForTest();
    const accepted = (await postSimulation(app, 'RISK_ACCEPTANCE')).json() as SimulationResult;
    expect(accepted.reductionPercent).toBe(0);
    expect(accepted.estimatedRemediationDays).toBe(21);
    expect(accepted.selected.estimatedRemediationDays).toBe(accepted.baseline.estimatedRemediationDays);

    const accelerated = (await postSimulation(app, 'ACCELERATED_PATCH')).json() as SimulationResult;
    expect(accelerated.selected.estimatedRemediationDays).toBe(11);
    expect(accelerated.selected.estimatedRemediationDays).toBeLessThan(accelerated.baseline.estimatedRemediationDays);
  });

  it('answers identical requests with identical bodies', async () => {
    const app = await appForTest();
    const first = await postSimulation(app, 'ISOLATE_THEN_PATCH');
    const second = await postSimulation(app, 'ISOLATE_THEN_PATCH');
    expect(second.body).toBe(first.body);
  });

  it('rejects an unknown strategy', async () => {
    const app = await appForTest();
    const response = await postSimulation(app, 'EXPLOIT_FIRST');
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('control-based strategies', () => {
  it('never weaken a stronger existing control', () => {
    for (const strategy of ['COMPENSATING_CONTROL', 'ISOLATE_THEN_PATCH'] as const) {
      for (const effectiveness of [0.9, 0.96, 0.98, 1]) {
        const result = runSimulation(simulationInput(strategy, { controls: [{ name: 'Strong control', effectiveness }] }));
        expect(result.selected.accumulatedExposure).toBeLessThanOrEqual(result.baseline.accumulatedExposure);
        expect(result.reductionPercent).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
