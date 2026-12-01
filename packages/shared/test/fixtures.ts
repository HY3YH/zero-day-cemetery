import {
  AffectedAssetSchema,
  VulnerabilitySchema,
  type AffectedAsset,
  type Vulnerability,
} from "../src/index";

export const SYNTHETIC_TIMESTAMP = "2026-01-01T00:00:00.000Z";

export function makeAffectedAsset(
  overrides: Record<string, unknown> = {},
): AffectedAsset {
  return AffectedAssetSchema.parse({
    assignmentId: "assignment-1",
    assetId: "asset-1",
    assetName: "Synthetic Web Host",
    criticality: 5,
    environment: "PRODUCTION",
    exposure: "INTERNET",
    owner: "Synthetic Operations",
    controls: [],
    status: "ACTIVE",
    assignedAt: SYNTHETIC_TIMESTAMP,
    remediationTaskIds: [],
    ...overrides,
  });
}

export function makeVulnerability(
  overrides: Record<string, unknown> = {},
): Vulnerability {
  return VulnerabilitySchema.parse({
    id: "CVE-2026-1000",
    summary: "[SYNTHETIC] Test vulnerability",
    description: "Synthetic test data only.",
    cvss: 8.8,
    cvssVector: null,
    cvssVersion: "3.1",
    severity: "HIGH",
    epss: 0.42,
    epssPercentile: 0.8,
    isKev: false,
    exploitationEvidence: "NONE",
    exploitationEvidenceSources: [],
    officialState: "CRITICAL",
    vendors: ["Synthetic Vendor"],
    products: ["Synthetic Product"],
    publishedAt: SYNTHETIC_TIMESTAMP,
    updatedAt: SYNTHETIC_TIMESTAMP,
    remediationAvailable: true,
    remediationSummary: "Apply and verify the synthetic update.",
    affectedAssets: [makeAffectedAsset()],
    dataOrigin: "SYNTHETIC",
    provenance: [
      {
        kind: "synthetic-seed",
        source: "SYNTHETIC",
        sourceName: "Synthetic unit test",
        sourceRecordId: "synthetic-test-record",
        retrievedAt: SYNTHETIC_TIMESTAMP,
      },
    ],
    references: [],
    ...overrides,
  });
}
