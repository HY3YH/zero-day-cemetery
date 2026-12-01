import { calculatePriority, type Asset, type PriorityInput } from '../domain.js';
import type { Repository } from '../db/repository.js';
import { NotFoundError } from '../utils/errors.js';
import { aiAnalysisResponseSchema, type AiAnalysisRequest, type AiAnalysisResponse, type AiProvider } from './types.js';
import { isAttackAutomationRequest } from './safe-context.js';

function highestExposure(assets: readonly Asset[]): Asset['exposure'] | null {
  if (assets.some((asset) => asset.exposure === 'INTERNET')) return 'INTERNET';
  if (assets.some((asset) => asset.exposure === 'LIMITED')) return 'LIMITED';
  if (assets.some((asset) => asset.exposure === 'INTERNAL')) return 'INTERNAL';
  return null;
}

export class AiService {
  public constructor(
    private readonly repository: Repository,
    private readonly localProvider: AiProvider,
    private readonly externalProvider?: AiProvider,
  ) {}

  public async analyze(request: AiAnalysisRequest): Promise<AiAnalysisResponse> {
    const vulnerability = request.vulnerabilityId
      ? this.repository.getVulnerability(request.vulnerabilityId.toUpperCase())
      : null;
    if (request.vulnerabilityId && !vulnerability) throw new NotFoundError(`Vulnerability ${request.vulnerabilityId} was not found`);
    const assignments = vulnerability ? this.repository.getAssignments(vulnerability.id) : [];
    const assets = assignments.map((assignment) => assignment.asset);
    const priorityInput: PriorityInput | null = vulnerability
      ? {
          isKev: vulnerability.isKev,
          exploitationEvidence: vulnerability.exploitationEvidence,
          epss: vulnerability.epss,
          cvss: vulnerability.cvss,
          assetCriticality: assets.length > 0 ? Math.max(...assets.map((asset) => asset.criticality)) : null,
          exposure: highestExposure(assets),
          remediationAvailable: vulnerability.remediationAvailable,
          controls: assets.flatMap((asset) => asset.controls),
        }
      : null;
    const context = {
      vulnerability,
      assignments,
      priority: priorityInput ? calculatePriority(priorityInput, this.repository.getSettings().weights) : null,
    };
    // Refusals are always handled locally so an external provider never receives an
    // offensive automation request.
    const provider = request.allowExternal && this.externalProvider && !isAttackAutomationRequest(request.question)
      ? this.externalProvider
      : this.localProvider;
    try {
      return aiAnalysisResponseSchema.parse(await provider.analyze(request, context));
    } catch (error) {
      if (provider === this.localProvider) throw error;
      return aiAnalysisResponseSchema.parse(await this.localProvider.analyze(request, context));
    }
  }
}
