import { DEMO_REFERENCE_TIME } from '../data/demo-data';
import type { AiResult, Vulnerability } from '../types';

export type AiMode = 'ANALYST' | 'EXECUTIVE' | 'REMEDIATION' | 'EVIDENCE';

function metric(value: number | null, suffix = '') {
  return value === null ? 'not available' : `${value}${suffix}`;
}

export function deterministicAiAnalysis(vulnerability: Vulnerability, mode: AiMode, userFocus = ''): AiResult {
  const assetNames = vulnerability.affectedAssets.map((asset) => asset.name).join(', ');
  const source = vulnerability.provenance[0];
  const focus = userFocus.trim().slice(0, 240);
  const commonSummary = `${vulnerability.id} is a ${vulnerability.severity.toLowerCase()}-severity synthetic scenario affecting ${vulnerability.product}. Its internal priority is ${vulnerability.priority.score}/100; this is separate from CVSS ${metric(vulnerability.cvss)} and EPSS ${metric(vulnerability.epss === null ? null : Number((vulnerability.epss * 100).toFixed(1)), '%')}.`;

  const modeSections: Record<AiMode, Array<{ heading: string; body: string }>> = {
    ANALYST: [
      { heading: 'Technical reading', body: `${vulnerability.description} Assigned systems: ${assetNames}.` },
      { heading: 'Evidence assessment', body: `Official evidence state: ${vulnerability.officialState}. KEV membership: ${vulnerability.isKev ? 'yes, in this synthetic dataset' : 'no'}. Exploitation evidence: ${vulnerability.exploitationEvidence}. Severity or probability alone is not treated as proof of exploitation.` },
      { heading: 'Prioritization', body: `The largest score drivers are ${vulnerability.priority.factors.slice().sort((a, b) => b.contribution - a.contribution).slice(0, 3).map((factor) => `${factor.label} (${factor.contribution.toFixed(1)} points)`).join(', ')}.` },
    ],
    EXECUTIVE: [
      { heading: 'Business view', body: `${vulnerability.affectedAssets.length} synthetic system${vulnerability.affectedAssets.length === 1 ? '' : 's'} may require coordinated maintenance. The scenario has a ${vulnerability.priority.category.toLowerCase()} internal action category.` },
      { heading: 'Decision requested', body: vulnerability.remediationAvailable ? 'Protect the approved maintenance window and require verification evidence before closure.' : 'Approve temporary isolation and control monitoring while a supported remediation path is identified.' },
      { heading: 'Evidence boundary', body: 'This local fallback summarizes validated fields only. It does not claim a breach, discover assets, or infer exploitation from CVSS or EPSS.' },
    ],
    REMEDIATION: [
      { heading: 'Recommended path', body: vulnerability.remediationGuidance },
      { heading: 'Operational guardrails', body: 'Test in a representative environment, preserve rollback steps, stage deployment by business criticality, and verify the final package or configuration state.' },
      { heading: 'Closure rule', body: 'Record verification evidence for every active assignment. A failed verification must reopen the vulnerability rather than marking it remediated.' },
    ],
    EVIDENCE: [
      { heading: 'What is known', body: `The record includes CVSS ${metric(vulnerability.cvss)}, EPSS ${metric(vulnerability.epss === null ? null : Number((vulnerability.epss * 100).toFixed(1)), '%')}, KEV ${vulnerability.isKev ? 'membership' : 'non-membership'}, and ${vulnerability.exploitationEvidence.toLowerCase()} exploitation evidence.` },
      { heading: 'What is missing', body: `${vulnerability.cvss === null ? 'CVSS is absent. ' : ''}${vulnerability.epss === null ? 'EPSS is absent. ' : ''}No scanner or incident telemetry is available to this local interface.` },
      { heading: 'Provenance', body: `Primary record ${source?.sourceRecordId ?? 'is unavailable'} was retrieved at ${source?.retrievedAt ?? 'an unknown time'}. All current fallback content is synthetic.` },
    ],
  };

  return {
    provider: 'Local deterministic fallback',
    dataMode: 'synthetic',
    generatedAt: DEMO_REFERENCE_TIME,
    title: `${mode === 'EXECUTIVE' ? 'Executive brief' : mode === 'REMEDIATION' ? 'Remediation plan' : mode === 'EVIDENCE' ? 'Evidence review' : 'Analyst explanation'} · ${vulnerability.id}`,
    summary: focus ? `${commonSummary} Requested focus: “${focus}”` : commonSummary,
    sections: modeSections[mode],
    checklist: [
      'Confirm the affected asset assignment and owner.',
      'Review source provenance and retrieval time.',
      vulnerability.remediationAvailable ? 'Stage the documented remediation with rollback coverage.' : 'Apply and monitor an approved compensating control.',
      'Attach verification evidence before closure.',
    ],
    uncertainty: [
      'This response uses synthetic seed data and does not describe a real incident.',
      ...(vulnerability.epss === null ? ['No EPSS estimate is present; the priority contribution defaults to zero.'] : []),
      'No active scanning, exploitation, or environment discovery was performed.',
    ],
    citations: vulnerability.provenance.map((item) => ({
      sourceName: item.sourceName,
      sourceRecordId: item.sourceRecordId,
      retrievedAt: item.retrievedAt,
      sourceUrl: item.sourceUrl,
    })),
  };
}
