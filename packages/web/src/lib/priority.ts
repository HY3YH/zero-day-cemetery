import type { PriorityFactor, PriorityResult, ScoringWeights, Vulnerability } from '../types';

const keyToWeight: Record<PriorityFactor['key'], keyof ScoringWeights> = {
  exploitation: 'exploitation',
  epss: 'epss',
  cvss: 'cvss',
  asset: 'asset',
  exposure: 'exposure',
  remediation: 'remediation',
  controls: 'controls',
};

function boundedWeight(value: number): number {
  return Number.isFinite(value) ? Math.min(1_000, Math.max(0, value)) : 0;
}

export function recalculatePriority(priority: PriorityResult, weights: ScoringWeights): PriorityResult {
  const safeWeights = Object.fromEntries(
    Object.entries(weights).map(([key, value]) => [key, boundedWeight(value)]),
  ) as unknown as ScoringWeights;
  const total = Object.values(safeWeights).reduce((sum, value) => sum + value, 0);
  const factors = priority.factors.map((factor): PriorityFactor => {
    const rawWeight = safeWeights[keyToWeight[factor.key]];
    const normalizedWeight = total > 0 ? (rawWeight / total) * 100 : 0;
    const normalizedValue = factor.rawValue === null || !Number.isFinite(factor.rawValue)
      ? 0
      : Math.min(1, Math.max(0, factor.rawValue));
    return {
      ...factor,
      weight: Number(normalizedWeight.toFixed(2)),
      contribution: Number((normalizedValue * normalizedWeight).toFixed(2)),
    };
  });
  const score = Number(Math.min(100, factors.reduce((sum, factor) => sum + factor.contribution, 0)).toFixed(2));
  return {
    score,
    category: score >= 80 ? 'IMMEDIATE' : score >= 60 ? 'HIGH' : score >= 35 ? 'PLANNED' : 'MONITOR',
    factors,
  };
}

export function applyScoringWeights(vulnerability: Vulnerability, weights: ScoringWeights): Vulnerability {
  return { ...vulnerability, priority: recalculatePriority(vulnerability.priority, weights) };
}
