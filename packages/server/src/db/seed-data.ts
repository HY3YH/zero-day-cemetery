import { deriveOfficialState, severityForCvss, vulnerabilitySchema, type Vulnerability } from '../domain.js';
import type { Repository } from './repository.js';

const vendors = ['Acme Systems', 'Borealis Labs', 'Cinder Cloud', 'Dusk Devices', 'Evergreen OSS'];
const products = ['Gateway', 'Ledger', 'Signal Hub', 'Archive', 'Agent'];
const environments = ['production', 'staging', 'development'];

function stableUuid(index: number, namespace = 4): string {
  return `00000000-0000-4${namespace.toString(16).padStart(3, '0')}-8000-${index.toString().padStart(12, '0')}`;
}

function syntheticVulnerability(index: number, now: Date): Vulnerability {
  const year = 2022 + (index % 4);
  // The fictional year 2099 keeps seeded records from matching, or being mistaken for, real CVE IDs.
  const id = `CVE-2099-${(10_000 + index).toString()}`;
  const cvss = Number(((index * 37) % 101 / 10).toFixed(1));
  const epss = Number(((index * 29) % 100 / 100).toFixed(2));
  const severity = severityForCvss(cvss);
  const isKev = index % 19 === 0;
  const exploitationEvidence = isKev ? 'CONFIRMED' : index % 23 === 0 ? 'SUSPECTED' : 'NONE';
  const publishedAt = new Date(Date.UTC(year, index % 12, (index % 27) + 1)).toISOString();
  const retrievedAt = now.toISOString();
  return vulnerabilitySchema.parse({
    id,
    summary: `Synthetic ${vendors[index % vendors.length]} ${products[index % products.length]} vulnerability ${index}`,
    description: 'Generated demonstration data. It does not describe verified exploitation or a real affected deployment.',
    vendor: vendors[index % vendors.length],
    product: products[index % products.length],
    publishedAt,
    updatedAt: publishedAt,
    retrievedAt,
    cvss,
    severity,
    epss,
    epssPercentile: Number(((index * 41) % 100 / 100).toFixed(2)),
    isKev,
    exploitationEvidence,
    exploitationEvidenceSource: exploitationEvidence === 'NONE' ? null : 'synthetic-seed',
    officialState: deriveOfficialState({
      allAssignmentsVerified: false,
      failedVerification: false,
      hasActiveTask: false,
      isKev,
      exploitationEvidence,
      severity,
      exposure: null,
      epss,
    }),
    remediationAvailable: index % 3 !== 0,
    provenance: [{
      sourceName: 'synthetic-seed',
      sourceRecordId: id,
      retrievedAt,
      updatedAt: publishedAt,
      synthetic: true,
    }],
  });
}

export interface SeedResult {
  vulnerabilities: number;
  assets: number;
  assignments: number;
  remediations: number;
}

export function seedSyntheticData(repository: Repository, now: Date = new Date()): SeedResult {
  const assetCount = 50;
  const vulnerabilityCount = 500;
  let createdAssets = 0;
  let createdVulnerabilities = 0;
  let assignments = 0;
  let remediations = 0;

  for (let index = 1; index <= assetCount; index += 1) {
    const id = stableUuid(index);
    if (!repository.getAsset(id)) {
      repository.createAsset({
        id,
        name: `Synthetic asset ${index.toString().padStart(3, '0')}`,
        criticality: (index % 5) + 1,
        environment: environments[index % environments.length] as string,
        owner: `team-${(index % 8) + 1}@example.invalid`,
        exposure: index % 7 === 0 ? 'INTERNET' : index % 3 === 0 ? 'LIMITED' : 'INTERNAL',
        controls: index % 4 === 0
          ? [{ name: 'Synthetic network segmentation', effectiveness: 0.55, notes: 'Demonstration control only.' }]
          : [],
      }, 'synthetic-seed');
      createdAssets += 1;
    }
  }

  for (let index = 1; index <= vulnerabilityCount; index += 1) {
    const value = syntheticVulnerability(index, now);
    if (!repository.getVulnerability(value.id)) {
      repository.upsertVulnerability(value, 'synthetic-seed');
      createdVulnerabilities += 1;
    }
    const assetId = stableUuid(((index - 1) % assetCount) + 1);
    repository.assignVulnerability(value.id, assetId, 'AFFECTED', 'synthetic-seed');
    assignments += 1;

    if (index <= 20) {
      const remediationId = stableUuid(index, 5);
      if (!repository.getRemediation(remediationId)) {
        repository.createRemediation({
          id: remediationId,
          vulnerabilityId: value.id,
          assetId,
          owner: `remediation-team-${(index % 4) + 1}@example.invalid`,
          dueDate: new Date(now.getTime() + (index + 2) * 86_400_000).toISOString(),
          notes: 'Synthetic remediation task for local demonstration.',
          status: index % 2 === 0 ? 'IN_PROGRESS' : 'OPEN',
        }, 'synthetic-seed');
        remediations += 1;
      }
    }
  }

  return {
    vulnerabilities: createdVulnerabilities,
    assets: createdAssets,
    assignments,
    remediations,
  };
}
