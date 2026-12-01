import type { OfficialState, Vulnerability } from '../types';

export type GhostContext = 'REMEDIATED' | 'MISSING_EVIDENCE' | 'HIGH_PRIORITY' | 'ROUTINE';

export interface GhostCommentary {
  context: GhostContext;
  commentary: string;
  operationalSummary: string;
}

// Mirrors the deterministic contract in @zdc/shared (createGhostCommentary):
// playful, never cruel, never implies unverified exploitation, and always
// pairs the humor with a plain operational summary so disabling it loses nothing.
const COMMENTARY: Readonly<Record<GhostContext, readonly string[]>> = {
  REMEDIATED: [
    'This grave can rest quietly while the verification record keeps watch.',
    'The resident ghost has accepted the patch notes and returned to its crypt.',
  ],
  MISSING_EVIDENCE: [
    'The fog is thick because the evidence file still has blank pages.',
    'This headstone wants facts before it earns a dramatic inscription.',
  ],
  HIGH_PRIORITY: [
    'This grave is rattling its chains near the front of the patch queue, based on the recorded risk factors.',
    'The gravediggers chalked this marker near the top of the dig list, based on its priority score.',
  ],
  ROUTINE: [
    'Quiet plot, tidy records, and no reason to wake the groundskeeper early.',
    'The local ghosts recommend routine monitoring and accurate paperwork.',
  ],
};

function stableHash(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function missingEvidenceFields(vulnerability: Vulnerability): string[] {
  const missing: string[] = [];
  if (vulnerability.cvss === null) missing.push('CVSS');
  if (vulnerability.epss === null) missing.push('EPSS');
  if (vulnerability.affectedAssets.length === 0) missing.push('affected assets');
  return missing;
}

function selectContext(vulnerability: Vulnerability, missing: readonly string[]): GhostContext {
  if (vulnerability.officialState === 'REMEDIATED') return 'REMEDIATED';
  if (missing.length > 0) return 'MISSING_EVIDENCE';
  if (vulnerability.priority.score >= 70) return 'HIGH_PRIORITY';
  return 'ROUTINE';
}

function summarize(
  vulnerability: Vulnerability,
  context: GhostContext,
  missing: readonly string[],
): string {
  if (context === 'REMEDIATED') {
    return `${vulnerability.id} is marked Remediated. Preserve its verification evidence.`;
  }
  if (context === 'MISSING_EVIDENCE') {
    return `${vulnerability.id} is missing ${missing.join(', ')}; those factors contribute predictably rather than being invented.`;
  }
  return `${vulnerability.id} holds internal priority ${vulnerability.priority.score}/100 and official state ${titleState(vulnerability.officialState)}.`;
}

function titleState(state: OfficialState): string {
  return state.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** Deterministic, disableable commentary for the highest-priority grave on screen. */
export function ghostCommentaryFor(vulnerability: Vulnerability): GhostCommentary {
  const missing = missingEvidenceFields(vulnerability);
  const context = selectContext(vulnerability, missing);
  const choices = COMMENTARY[context];
  const commentary = choices[stableHash(`${vulnerability.id}:${context}`) % choices.length] ?? choices[0] ?? '';
  return { context, commentary, operationalSummary: summarize(vulnerability, context, missing) };
}
