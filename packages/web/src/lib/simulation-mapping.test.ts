import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { vi } from 'vitest';
import { ApiBoundaryError, apiClient, mapSimulationResult, strategyFromServer, strategyToServer } from './api-client';
import { deterministicSimulation, SIMULATION_STRATEGIES, STRATEGY_LABELS, STRATEGY_SUMMARIES } from './simulation';
import { SimulatorPage } from '../pages/simulator-page';
import { AppProviders } from '../state/app-providers';
import type { SimulationInput, SimulationResult, SimulationStrategy } from '../types';

const LABEL = 'Hypothetical simulation — not exploitation evidence.';

// The simulator page defaults: 21-day delay, 75% exposure, criticality 5, 35% controls, 24 systems.
const DEFAULT_INPUT: SimulationInput = {
  patchDelayDays: 21,
  internetExposure: 0.75,
  businessCriticality: 5,
  controlEffectiveness: 0.35,
  strategy: 'ISOLATE_THEN_PATCH',
  systemCount: 24,
};

// Per-day exposure of the default scenario: priority 82 x internet-facing x (1 - 0.35) x 24 systems.
const BASELINE_DAILY = 1_279.2;

function round4(value: number) {
  return Math.round((value + Number.EPSILON) * 10_000) / 10_000;
}

// One outcome in the shape POST /api/simulations returns: exposure stops after the remediation day.
function serverOutcome(modelStrategy: string, days: number, dailyExposure: number, tier = 'MODERATE', horizonDays = 30) {
  let total = 0;
  const trajectory = Array.from({ length: horizonDays }, (_, index) => {
    const day = index + 1;
    const exposure = day <= days ? dailyExposure : 0;
    total += exposure;
    return { day, dailyExposure: exposure, accumulatedExposure: round4(total) };
  });
  return { modelStrategy, estimatedRemediationDays: days, accumulatedExposure: round4(total), simulatedBusinessImpact: tier, trajectory };
}

type ServerOutcome = ReturnType<typeof serverOutcome>;

function serverPayload(strategy: string, baseline: ServerOutcome, selected: ServerOutcome, reductionPercent: number) {
  return {
    label: LABEL,
    strategy,
    affectedSystems: Array.from({ length: 24 }, (_, index) => `Synthetic modeled system ${index + 1}`),
    simulatedBusinessImpact: selected.simulatedBusinessImpact,
    exposureTrajectory: selected.trajectory,
    estimatedRemediationDays: selected.estimatedRemediationDays,
    accumulatedExposure: selected.accumulatedExposure,
    reductionPercent,
    baseline,
    selected,
    alternative: {
      strategy,
      estimatedRemediationDays: selected.estimatedRemediationDays,
      accumulatedExposure: selected.accumulatedExposure,
      improvementPercent: reductionPercent,
    },
  };
}

const baselineOutcome = () => serverOutcome('STANDARD_PATCH', 21, BASELINE_DAILY);

// Server responses for the default inputs (the values packages/server/tests/simulation.test.ts checks).
const SERVER_DEFAULTS: Record<SimulationStrategy, () => ReturnType<typeof serverPayload>> = {
  ACCELERATED_PATCH: () => serverPayload('ACCELERATED_PATCH', baselineOutcome(), serverOutcome('ACCELERATED_PATCH', 11, BASELINE_DAILY, 'LOW'), 47.62),
  ISOLATE_THEN_PATCH: () => serverPayload('ISOLATE_THEN_PATCH', baselineOutcome(), serverOutcome('PATCH_AND_ISOLATE', 3, 196.8, 'LOW'), 97.8),
  COMPENSATING_CONTROL: () => serverPayload('COMPENSATING_CONTROL', baselineOutcome(), serverOutcome('CONTROL_HARDENING', 21, 688.8), 46.15),
  RISK_ACCEPTANCE: () => serverPayload('RISK_ACCEPTANCE', baselineOutcome(), baselineOutcome(), 0),
};

// Answers POST /api/simulations; every other request fails like an absent server.
function mockSimulationApi(respond: (body: Record<string, unknown>) => unknown) {
  const requests: Array<Record<string, unknown>> = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^https?:\/\/[^/]+/u, '').split('?')[0] ?? '';
    if (path !== '/api/simulations') throw new TypeError(`Local API offline for ${path}`);
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    requests.push(body);
    const text = JSON.stringify(respond(body));
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => text } as unknown as Response;
  }));
  return requests;
}

function headline(result: SimulationResult) {
  return [result.estimatedRemediationDays, result.baselineRemediationDays, result.reductionPercent];
}

describe('simulator strategy mapping', () => {
  it('sends each simulator option as its explicit API strategy', async () => {
    expect(SIMULATION_STRATEGIES.map(strategyToServer)).toEqual(['ACCELERATED_PATCH', 'ISOLATE_THEN_PATCH', 'COMPENSATING_CONTROL', 'RISK_ACCEPTANCE']);
    const requests = mockSimulationApi((body) => SERVER_DEFAULTS[body.strategy as SimulationStrategy]());
    for (const strategy of SIMULATION_STRATEGIES) {
      const result = await apiClient.simulate({ ...DEFAULT_INPUT, strategy });
      expect(result.connected).toBe(true);
      expect(result.data.strategy).toBe(strategy);
    }
    expect(requests.map((body) => body.strategy)).toEqual([...SIMULATION_STRATEGIES]);
    expect(requests[0]).toMatchObject({ priority: 82, patchDelayDays: 21, internetExposure: true, businessCriticality: 5 });
  });

  it('reads explicit and legacy API strategies by the model profile they run', () => {
    for (const strategy of SIMULATION_STRATEGIES) expect(strategyFromServer(strategy)).toBe(strategy);
    expect(strategyFromServer('IMMEDIATE_PATCH')).toBe('ISOLATE_THEN_PATCH');
    expect(strategyFromServer('STAGED_PATCH')).toBe('ACCELERATED_PATCH');
    expect(strategyFromServer('MONITOR_ONLY')).toBe('RISK_ACCEPTANCE');
    // Network isolation alone has no simulator option, so it is never shown under another name.
    expect(() => strategyFromServer('SEGMENTATION_FIRST')).toThrow(ApiBoundaryError);
    expect(() => strategyFromServer('EXPLOIT_FIRST')).toThrow(ApiBoundaryError);
    expect(() => strategyFromServer(undefined)).toThrow(ApiBoundaryError);
  });
});

describe('mapSimulationResult', () => {
  it('uses the selected outcome for days and the solid line, and the baseline for the dashed line', () => {
    const payload = SERVER_DEFAULTS.ISOLATE_THEN_PATCH();
    const result = mapSimulationResult(payload);

    expect(result).toMatchObject({
      label: LABEL,
      strategy: 'ISOLATE_THEN_PATCH',
      affectedSystems: 24,
      impactTier: 'LOW',
      estimatedRemediationDays: 3,
      baselineRemediationDays: 21,
      accumulatedBaseline: 26_863.2,
      accumulatedStrategy: 590.4,
      reductionPercent: 97.8,
      dataMode: 'synthetic',
    });
    expect(result.trajectory.map((point) => point.day)).toEqual(payload.baseline.trajectory.map((point) => point.day));
    expect(result.trajectory.map((point) => point.baselineExposure)).toEqual(payload.baseline.trajectory.map((point) => point.dailyExposure));
    expect(result.trajectory.map((point) => point.strategyExposure)).toEqual(payload.selected.trajectory.map((point) => point.dailyExposure));
    // Real per-day values, not baseline x (1 - reduction): the strategy is patched after day 3.
    expect(result.trajectory[3]).toEqual({ day: 4, baselineExposure: BASELINE_DAILY, strategyExposure: 0 });
  });

  it('maps risk acceptance to the baseline itself with a 0% reduction', () => {
    const result = mapSimulationResult(SERVER_DEFAULTS.RISK_ACCEPTANCE());
    expect(headline(result)).toEqual([21, 21, 0]);
    expect(result.strategy).toBe('RISK_ACCEPTANCE');
    expect(result.accumulatedStrategy).toBe(result.accumulatedBaseline);
    expect(result.trajectory.every((point) => point.strategyExposure === point.baselineExposure)).toBe(true);
  });

  it('maps the default outcome of each strategy', () => {
    expect(Object.fromEntries(SIMULATION_STRATEGIES.map((strategy) => [strategy, headline(mapSimulationResult(SERVER_DEFAULTS[strategy]()))]))).toEqual({
      ACCELERATED_PATCH: [11, 21, 47.62],
      ISOLATE_THEN_PATCH: [3, 21, 97.8],
      COMPENSATING_CONTROL: [21, 21, 46.15],
      RISK_ACCEPTANCE: [21, 21, 0],
    });
  });

  it('clamps the reduction to [0, 100]', () => {
    const payload = SERVER_DEFAULTS.ACCELERATED_PATCH();
    expect(mapSimulationResult({ ...payload, reductionPercent: -4 }).reductionPercent).toBe(0);
    expect(mapSimulationResult({ ...payload, reductionPercent: 140 }).reductionPercent).toBe(100);
  });

  it('rejects responses without the label, both outcomes, aligned days, or a simulator strategy', () => {
    const payload = SERVER_DEFAULTS.ACCELERATED_PATCH();
    const { baseline: _baseline, selected: _selected, ...legacyShape } = payload;
    const shortSelected = { ...payload.selected, trajectory: payload.selected.trajectory.slice(1) };
    for (const invalid of [
      { ...payload, label: 'Simulation' },
      legacyShape,
      { ...payload, selected: shortSelected },
      { ...payload, reductionPercent: undefined },
      { ...payload, strategy: 'SEGMENTATION_FIRST' },
    ]) {
      expect(() => mapSimulationResult(invalid)).toThrow(ApiBoundaryError);
    }
  });

  it('falls back to the local model when the API answers for another strategy or an old shape', async () => {
    mockSimulationApi(() => SERVER_DEFAULTS.RISK_ACCEPTANCE());
    const mismatch = await apiClient.simulate({ ...DEFAULT_INPUT, strategy: 'ACCELERATED_PATCH' });
    expect(mismatch.connected).toBe(false);
    expect(mismatch.data).toEqual(deterministicSimulation({ ...DEFAULT_INPUT, strategy: 'ACCELERATED_PATCH' }));

    mockSimulationApi(() => {
      const { baseline: _baseline, selected: _selected, ...legacyShape } = SERVER_DEFAULTS.ACCELERATED_PATCH();
      return legacyShape;
    });
    const legacy = await apiClient.simulate({ ...DEFAULT_INPUT, strategy: 'ACCELERATED_PATCH' });
    expect(legacy.connected).toBe(false);
    expect(legacy.notice).toMatch(/local deterministic model/u);
  });
});

describe('browser fallback simulation', () => {
  const variants: ReadonlyArray<Partial<SimulationInput>> = [
    {},
    { patchDelayDays: 1 },
    { patchDelayDays: 2 },
    { patchDelayDays: 90 },
    { internetExposure: 0 },
    { controlEffectiveness: 0 },
    { controlEffectiveness: 0.95 },
    { controlEffectiveness: 1 },
    { businessCriticality: 1, systemCount: 1 },
    { systemCount: 500 },
  ];

  it('returns the same default outcomes as the API for each strategy', () => {
    const outcomes = Object.fromEntries(SIMULATION_STRATEGIES.map((strategy) => [strategy, headline(deterministicSimulation({ ...DEFAULT_INPUT, strategy }))]));
    expect(outcomes).toEqual({
      ACCELERATED_PATCH: [11, 21, 47.62],
      ISOLATE_THEN_PATCH: [3, 21, 97.8],
      COMPENSATING_CONTROL: [21, 21, 46.15],
      RISK_ACCEPTANCE: [21, 21, 0],
    });
    for (const strategy of SIMULATION_STRATEGIES) {
      expect(deterministicSimulation({ ...DEFAULT_INPUT, strategy })).toEqual(mapSimulationResult(SERVER_DEFAULTS[strategy]()));
    }
  });

  it('keeps risk acceptance at a 0% reduction with the baseline days and trajectory', () => {
    for (const variant of variants) {
      const input = { ...DEFAULT_INPUT, ...variant, strategy: 'RISK_ACCEPTANCE' as const };
      const result = deterministicSimulation(input);
      expect(result.reductionPercent).toBe(0);
      expect(result.estimatedRemediationDays).toBe(result.baselineRemediationDays);
      expect(result.baselineRemediationDays).toBe(input.patchDelayDays);
      expect(result.accumulatedStrategy).toBe(result.accumulatedBaseline);
      expect(result.trajectory.every((point) => point.strategyExposure === point.baselineExposure)).toBe(true);
    }
  });

  it('finishes accelerated patching before the baseline and keeps baseline exposure until then', () => {
    for (const patchDelayDays of [2, 7, 21, 90]) {
      const result = deterministicSimulation({ ...DEFAULT_INPUT, patchDelayDays, strategy: 'ACCELERATED_PATCH' });
      expect(result.estimatedRemediationDays).toBe(Math.ceil(patchDelayDays / 2));
      expect(result.estimatedRemediationDays).toBeLessThan(result.baselineRemediationDays);
      for (const point of result.trajectory) {
        expect(point.strategyExposure).toBe(point.day <= result.estimatedRemediationDays ? point.baselineExposure : 0);
      }
    }
  });

  it('labels every strategy, stays deterministic, and keeps the reduction within [0, 100]', () => {
    for (const strategy of SIMULATION_STRATEGIES) {
      for (const variant of variants) {
        const input = { ...DEFAULT_INPUT, ...variant, strategy };
        const result = deterministicSimulation(input);
        expect(result.label).toBe(LABEL);
        expect(result.strategy).toBe(strategy);
        expect(result.dataMode).toBe('synthetic');
        expect(deterministicSimulation({ ...input })).toEqual(result);
        expect(result.reductionPercent).toBeGreaterThanOrEqual(0);
        expect(result.reductionPercent).toBeLessThanOrEqual(100);
        const expected = result.accumulatedBaseline > 0
          ? Math.min(100, Math.max(0, Number((((result.accumulatedBaseline - result.accumulatedStrategy) / result.accumulatedBaseline) * 100).toFixed(2))))
          : 0;
        expect(result.reductionPercent).toBe(expected);
      }
    }
  });
});

describe('simulator page', () => {
  function renderSimulator() {
    return render(createElement(AppProviders, null, createElement(SimulatorPage)));
  }

  it('lists the four options and describes risk acceptance as no reduction in the browser fallback', async () => {
    const user = userEvent.setup();
    renderSimulator();
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(SIMULATION_STRATEGIES.map((strategy) => STRATEGY_LABELS[strategy]));

    await user.selectOptions(screen.getByRole('combobox'), 'RISK_ACCEPTANCE');
    await user.click(screen.getByRole('button', { name: 'Run deterministic scenario' }));

    const panel = await screen.findByRole('region', { name: 'Risk acceptance' });
    expect(within(panel).getByText(STRATEGY_SUMMARIES.RISK_ACCEPTANCE)).toBeTruthy();
    expect(STRATEGY_SUMMARIES.RISK_ACCEPTANCE).toMatch(/does not reduce modeled exposure/u);
    expect(within(panel).getByText('0%')).toBeTruthy();
    const hero = screen.getByRole('region', { name: 'Modeled defensive outcome' });
    expect(within(hero).getByText('Baseline: 21 days')).toBeTruthy();
    expect(within(hero).getByText(LABEL)).toBeTruthy();
    expect(screen.getByText('Local fallback result')).toBeTruthy();
  });

  it('shows the selected strategy days, the baseline days, and its own trajectory in API mode', async () => {
    const requests = mockSimulationApi((body) => SERVER_DEFAULTS[body.strategy as SimulationStrategy]());
    const user = userEvent.setup();
    renderSimulator();

    await user.selectOptions(screen.getByRole('combobox'), 'ACCELERATED_PATCH');
    await user.click(screen.getByRole('button', { name: 'Run deterministic scenario' }));

    const panel = await screen.findByRole('region', { name: 'Accelerated patch' });
    expect(requests.map((body) => body.strategy)).toEqual(['ACCELERATED_PATCH']);
    expect(within(panel).getByText(STRATEGY_SUMMARIES.ACCELERATED_PATCH)).toBeTruthy();
    expect(within(panel).getByText('47.62%')).toBeTruthy();
    const hero = screen.getByRole('region', { name: 'Modeled defensive outcome' });
    expect(within(hero).getByText('11')).toBeTruthy();
    expect(within(hero).getByText('Baseline: 21 days')).toBeTruthy();
    expect(screen.queryByText('Local fallback result')).toBeNull();

    const rows = within(screen.getByRole('table', { name: 'Selected exposure trajectory values' })).getAllByRole('row');
    expect(within(rows[11] as HTMLElement).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['11', '1279.2', '1279.2']);
    expect(within(rows[12] as HTMLElement).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['12', '1279.2', '0']);
  });
});
