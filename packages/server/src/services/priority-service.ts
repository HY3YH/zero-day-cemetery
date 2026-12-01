import { calculatePriority, type Asset, type PartialPriorityWeights, type PriorityInput, type PriorityResult, type Vulnerability } from '../domain.js';
import type { Repository } from '../db/repository.js';

function highestExposure(assets: readonly Asset[]): Asset['exposure'] | null {
  if (assets.some((asset) => asset.exposure === 'INTERNET')) return 'INTERNET';
  if (assets.some((asset) => asset.exposure === 'LIMITED')) return 'LIMITED';
  if (assets.some((asset) => asset.exposure === 'INTERNAL')) return 'INTERNAL';
  return null;
}

export function priorityInputForVulnerability(repository: Repository, vulnerability: Vulnerability): PriorityInput {
  const assets = repository.getAssignments(vulnerability.id).map((assignment) => assignment.asset);
  return {
    isKev: vulnerability.isKev,
    exploitationEvidence: vulnerability.exploitationEvidence,
    epss: vulnerability.epss,
    cvss: vulnerability.cvss,
    assetCriticality: assets.length > 0 ? Math.max(...assets.map((asset) => asset.criticality)) : null,
    exposure: highestExposure(assets),
    remediationAvailable: vulnerability.remediationAvailable,
    controls: assets.flatMap((asset) => asset.controls),
  };
}

export function priorityForVulnerability(
  repository: Repository,
  vulnerability: Vulnerability,
  weights: PartialPriorityWeights = repository.getSettings().weights,
): PriorityResult {
  return calculatePriority(priorityInputForVulnerability(repository, vulnerability), weights);
}
