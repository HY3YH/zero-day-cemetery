import { apiClient } from './api-client';
import { deterministicAiAnalysis } from './local-ai';
import { deterministicSimulation } from './simulation';
import { demoVulnerabilities } from '../data/demo-data';
import type { SimulationInput } from '../types';

const input: SimulationInput = {
  patchDelayDays: 19,
  internetExposure: 0.7,
  businessCriticality: 4,
  controlEffectiveness: 0.45,
  strategy: 'ISOLATE_THEN_PATCH',
  systemCount: 31,
};

describe('deterministic local fallbacks', () => {
  it('returns byte-equivalent simulation values for identical input', () => {
    expect(deterministicSimulation(input)).toEqual(deterministicSimulation({ ...input }));
    expect(deterministicSimulation(input).label).toBe('Hypothetical simulation — not exploitation evidence.');
  });

  it('renders AI output deterministically with citations and uncertainty', () => {
    const first = deterministicAiAnalysis(demoVulnerabilities[0], 'ANALYST', 'Explain the evidence.');
    const second = deterministicAiAnalysis(demoVulnerabilities[0], 'ANALYST', 'Explain the evidence.');
    expect(first).toEqual(second);
    expect(first.provider).toBe('Local deterministic fallback');
    expect(first.citations[0].retrievedAt).toBeTruthy();
    expect(first.uncertainty.join(' ')).toMatch(/synthetic/i);
  });

  it('falls back to clearly synthetic records when the API is offline', async () => {
    const result = await apiClient.vulnerabilities();
    expect(result.mode).toBe('synthetic');
    expect(result.notice).toMatch(/synthetic/i);
    expect(result.data).toHaveLength(48);
    expect(result.data.every((record) => record.provenance.every((source) => source.kind === 'synthetic-seed'))).toBe(true);
  });
});
