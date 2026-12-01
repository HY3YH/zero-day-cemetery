import { describe, expect, it } from "vitest";

import {
  SYNTHETIC_COMBINATION_LABEL,
  SYNTHETIC_DATASET_LABEL,
  SyntheticDatasetSchema,
  findDuplicateCveIds,
  generateSyntheticDataset,
} from "../src/index";

describe("deterministic synthetic fixture generator", () => {
  it("creates 500 clearly labeled vulnerability/asset combinations by default", () => {
    const dataset = generateSyntheticDataset();

    expect(dataset.label).toBe(SYNTHETIC_DATASET_LABEL);
    expect(dataset.provenance).toBe("synthetic-seed");
    expect(dataset.vulnerabilities).toHaveLength(500);
    expect(dataset.assets).toHaveLength(500);
    expect(dataset.combinations).toHaveLength(500);
    expect(dataset.combinations.every((item) => item.label === SYNTHETIC_COMBINATION_LABEL)).toBe(true);
    expect(dataset.combinations.every((item) => item.provenance === "synthetic-seed")).toBe(true);
    expect(dataset.vulnerabilities.every((item) => item.dataOrigin === "SYNTHETIC")).toBe(true);
    expect(
      dataset.vulnerabilities.every((item) =>
        item.provenance.some((record) => record.kind === "synthetic-seed"),
      ),
    ).toBe(true);
    expect(SyntheticDatasetSchema.safeParse(dataset).success).toBe(true);
  });

  it("is deterministic for a fixed seed and produces no duplicate CVE IDs", () => {
    const first = generateSyntheticDataset({ count: 200, seed: 42 });
    const second = generateSyntheticDataset({ count: 200, seed: 42 });

    expect(first).toEqual(second);
    expect(findDuplicateCveIds(first.vulnerabilities.map((item) => item.id))).toEqual([]);
    expect(new Set(first.assets.map((item) => item.id)).size).toBe(first.assets.length);
  });

  it("changes generated metrics when the seed changes while preserving IDs", () => {
    const first = generateSyntheticDataset({ count: 200, seed: 1 });
    const second = generateSyntheticDataset({ count: 200, seed: 2 });

    expect(first.vulnerabilities[0]?.id).toBe(second.vulnerabilities[0]?.id);
    expect(first.vulnerabilities[0]?.epss).not.toBe(second.vulnerabilities[0]?.epss);
  });
});

describe("synthetic dataset integrity", () => {
  it("rejects broken vulnerability/asset references", () => {
    const dataset = generateSyntheticDataset();
    const firstCombination = dataset.combinations[0];
    if (!firstCombination) throw new Error("Expected a generated combination");

    const corrupted = {
      ...dataset,
      combinations: [
        { ...firstCombination, assetId: "synthetic-asset-9999" },
        ...dataset.combinations.slice(1),
      ],
    };
    expect(SyntheticDatasetSchema.safeParse(corrupted).success).toBe(false);
  });
});
