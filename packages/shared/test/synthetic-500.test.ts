import { beforeAll, describe, expect, it } from "vitest";

import {
  SYNTHETIC_COMBINATION_LABEL,
  SyntheticDatasetSchema,
  cvssSeverityForScore,
  generateSyntheticDataset,
  type SyntheticDataset,
} from "../src/index";

let dataset: SyntheticDataset;

beforeAll(() => {
  dataset = generateSyntheticDataset({ count: 500, seed: 2_026, baseTimestamp: "2026-01-01T00:00:00.000Z" });
});

describe("500-combination polished demonstration dataset", () => {
  it("contains exactly 500 one-to-one vulnerability and asset combinations", () => {
    expect(dataset.vulnerabilities).toHaveLength(500);
    expect(dataset.assets).toHaveLength(500);
    expect(dataset.combinations).toHaveLength(500);
  });

  it("labels every combination and record as synthetic", () => {
    expect(dataset.provenance).toBe("synthetic-seed");
    expect(dataset.combinations.every((item) => item.label === SYNTHETIC_COMBINATION_LABEL && item.provenance === "synthetic-seed")).toBe(true);
    expect(dataset.vulnerabilities.every((item) => item.dataOrigin === "SYNTHETIC")).toBe(true);
    expect(dataset.assets.every((item) => item.dataOrigin === "SYNTHETIC")).toBe(true);
  });

  it("uses only fictional owners and descriptions", () => {
    expect(dataset.assets.every((asset) => (asset.owner ?? "").startsWith("Synthetic Team "))).toBe(true);
    expect(dataset.vulnerabilities.every((item) => item.summary.startsWith("[SYNTHETIC]") && item.description.includes("not verified intelligence"))).toBe(true);
  });

  it("contains the deterministic KEV and non-KEV distribution", () => {
    expect(dataset.vulnerabilities.filter((item) => item.isKev)).toHaveLength(27);
    expect(dataset.vulnerabilities.filter((item) => !item.isKev)).toHaveLength(473);
  });

  it("contains confirmed, suspected, and absent synthetic evidence", () => {
    expect(dataset.vulnerabilities.filter((item) => item.exploitationEvidence === "CONFIRMED")).toHaveLength(43);
    expect(dataset.vulnerabilities.filter((item) => item.exploitationEvidence === "SUSPECTED")).toHaveLength(42);
    expect(dataset.vulnerabilities.filter((item) => item.exploitationEvidence === "NONE")).toHaveLength(415);
  });

  it("contains both remediation availability outcomes", () => {
    expect(dataset.vulnerabilities.filter((item) => item.remediationAvailable)).toHaveLength(375);
    expect(dataset.vulnerabilities.filter((item) => !item.remediationAvailable)).toHaveLength(125);
  });

  it("contains controlled and uncontrolled asset contexts", () => {
    expect(dataset.assets.filter((item) => item.controls.length > 0)).toHaveLength(333);
    expect(dataset.assets.filter((item) => item.controls.length === 0)).toHaveLength(167);
  });

  it("keeps every relationship internally referential", () => {
    const vulnerabilities = new Map(dataset.vulnerabilities.map((item) => [item.id, item]));
    const assets = new Set(dataset.assets.map((item) => item.id));
    for (const combination of dataset.combinations) {
      const vulnerability = vulnerabilities.get(combination.vulnerabilityId);
      expect(vulnerability?.affectedAssets.some((item) => item.assignmentId === combination.assignmentId && item.assetId === combination.assetId)).toBe(true);
      expect(assets.has(combination.assetId)).toBe(true);
    }
  });

  it("contains no duplicate identifiers", () => {
    expect(new Set(dataset.vulnerabilities.map((item) => item.id)).size).toBe(500);
    expect(new Set(dataset.assets.map((item) => item.id)).size).toBe(500);
    expect(new Set(dataset.combinations.map((item) => item.assignmentId)).size).toBe(500);
  });

  it("derives every severity from its CVSS value", () => {
    expect(dataset.vulnerabilities.every((item) => item.severity === cvssSeverityForScore(item.cvss))).toBe(true);
  });

  it("keeps retrieval and update timestamps at or after publication", () => {
    expect(dataset.vulnerabilities.every((item) =>
      item.updatedAt !== null && item.publishedAt !== null && Date.parse(item.updatedAt) >= Date.parse(item.publishedAt),
    )).toBe(true);
    expect(dataset.vulnerabilities.every((item) =>
      item.publishedAt !== null && Date.parse(item.provenance[0]?.retrievedAt ?? "") >= Date.parse(item.publishedAt),
    )).toBe(true);
  });

  it("round-trips through the strict dataset schema", () => {
    expect(SyntheticDatasetSchema.safeParse(dataset).success).toBe(true);
  });

  it("is byte-for-byte deterministic for identical seed and clock", () => {
    const repeated = generateSyntheticDataset({ count: 500, seed: 2_026, baseTimestamp: "2026-01-01T00:00:00.000Z" });
    expect(repeated).toEqual(dataset);
  });
});
