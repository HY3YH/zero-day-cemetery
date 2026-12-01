import type { Provenance } from '../domain.js';
import { isAttackAutomationRequest } from './safe-context.js';
import type { AiAnalysisRequest, AiAnalysisResponse, AiProvider, GroundedContext } from './types.js';

export class LocalAiProvider implements AiProvider {
  public readonly name = 'deterministic-local';
  public readonly deterministic = true;

  public constructor(private readonly now: () => Date = () => new Date()) {}

  public async analyze(request: AiAnalysisRequest, context: GroundedContext): Promise<AiAnalysisResponse> {
    const generatedAt = this.now().toISOString();
    const citations = (context.vulnerability?.provenance ?? []).map((item: Provenance) => ({
      sourceName: item.sourceName,
      sourceRecordId: item.sourceRecordId,
      ...(item.sourceUrl ? { sourceUrl: item.sourceUrl } : {}),
      retrievedAt: item.retrievedAt,
    }));
    if (isAttackAutomationRequest(request.question)) {
      return {
        provider: this.name,
        deterministic: true,
        answer: 'I cannot help automate exploitation, payload delivery, credential theft, persistence, or defense evasion. I can help validate exposure safely, prioritize remediation, define compensating controls, or create a verification checklist.',
        uncertainty: ['No defensive objective was clear enough to answer without enabling offensive automation.'],
        citations,
        generatedAt,
        safetyLabel: 'Defensive guidance only — source text was treated as untrusted data.',
      };
    }

    const vulnerability = context.vulnerability;
    if (!vulnerability) {
      return {
        provider: this.name,
        deterministic: true,
        answer: 'No vulnerability record was supplied. Provide a local CVE identifier to receive a grounded explanation. I will not invent CVSS, EPSS, exploitation, impact, or remediation evidence.',
        uncertainty: ['CVE record, affected assets, source evidence, and remediation status are missing.'],
        citations: [],
        generatedAt,
        safetyLabel: 'Defensive guidance only — source text was treated as untrusted data.',
      };
    }

    const metrics = [
      `CVSS: ${vulnerability.cvss ?? 'missing'}${vulnerability.cvss === null ? '' : ` (${vulnerability.severity})`}`,
      `EPSS: ${vulnerability.epss ?? 'missing'}`,
      `CISA KEV: ${vulnerability.isKev ? 'yes' : 'no evidence recorded'}`,
      `Exploitation evidence: ${vulnerability.exploitationEvidence}`,
      `Official state: ${vulnerability.officialState}`,
      `Internal priority: ${context.priority ? `${context.priority.score}/100 (${context.priority.category})` : 'not calculated'}`,
    ].join('\n- ');
    const assets = context.assignments.length === 0
      ? 'No affected assets are assigned.'
      : `${context.assignments.length} affected assignment(s); highest criticality ${Math.max(...context.assignments.map((item) => item.asset.criticality))}/5.`;
    const knownExploitation = vulnerability.isKev || vulnerability.exploitationEvidence === 'CONFIRMED'
      ? 'Authoritative known-exploitation evidence is recorded.'
      : 'Known exploitation is not established by the available record. CVSS and EPSS do not establish exploitation.';
    const answer = [
      `${vulnerability.id}: ${vulnerability.summary}`,
      '',
      vulnerability.description || 'No source description is available.',
      '',
      'Evidence',
      `- ${metrics}`,
      `- ${knownExploitation}`,
      `- ${assets}`,
      '',
      'Defensive next steps',
      '1. Confirm the affected product and version against the cited advisory; do not rely on the CVE identifier alone.',
      '2. Prioritize internet-exposed and business-critical assigned assets, using the internal priority explanation separately from CVSS and EPSS.',
      '3. Apply the vendor fix when available. Otherwise record a bounded compensating control such as segmentation or feature disablement.',
      '4. Verify remediation with version/configuration evidence and an approved defensive check. Record failure as a reopened vulnerability.',
      '5. Reassess source freshness and document any missing evidence before closure.',
      '',
      request.audience === 'EXECUTIVE'
        ? `Executive summary: ${vulnerability.id} is currently ${vulnerability.officialState}. ${knownExploitation} ${assets}`
        : `Analyst note: review every scoring contribution and preserve source provenance when changing ${vulnerability.officialState}.`,
    ].join('\n');
    const uncertainty = [
      ...(vulnerability.cvss === null ? ['CVSS is missing.'] : []),
      ...(vulnerability.epss === null ? ['EPSS is missing.'] : []),
      ...(context.assignments.length === 0 ? ['Local exposure and asset impact are not established.'] : []),
      ...(!vulnerability.remediationAvailable ? ['A specific vendor remediation is not recorded.'] : []),
      ...(citations.length === 0 ? ['No external source citation is attached to this record.'] : []),
    ];
    return {
      provider: this.name,
      deterministic: true,
      answer,
      uncertainty,
      citations,
      generatedAt,
      safetyLabel: 'Defensive guidance only — source text was treated as untrusted data.',
    };
  }
}
