import { describe, expect, it } from "vitest";

import {
  PRIORITY_FACTOR_KEYS,
  PriorityWeightsSchema,
  calculatePriority,
  normalizePriorityWeights,
} from "../src/index";
import { makeAffectedAsset } from "./fixtures";

describe("explainable priority scoring", () => {
  it("returns 0-100 internal priority and all factor contributions", () => {
    const result = calculatePriority({
      isKev: true,
      exploitationEvidence: "CONFIRMED",
      epss: 1,
      cvss: 10,
      affectedAssets: [makeAffectedAsset()],
      remediationAvailable: true,
    });

    expect(result.score).toBe(100);
    expect(result.category).toBe("CRITICAL");
    expect(result.label).toBe("Internal priority — not CVSS or EPSS");
    expect(result.breakdown.map((factor) => factor.factor)).toEqual(PRIORITY_FACTOR_KEYS);
  });

  it("normalizes nonnegative weights and makes custom emphasis predictable", () => {
    const configured = {
      exploitation: 100,
      epss: 0,
      cvss: 0,
      assetCriticality: 0,
      exposure: 0,
      remediationAvailability: 0,
      controls: 0,
    };
    const normalized = normalizePriorityWeights(configured);
    expect(normalized.exploitation).toBe(1);
    expect(Object.values(normalized).reduce((sum, weight) => sum + weight, 0)).toBe(1);
    expect(calculatePriority({ isKev: true }, configured).score).toBe(100);
    expect(calculatePriority({ isKev: false }, configured).score).toBe(0);
  });

  it("rejects negative or all-zero complete weight sets", () => {
    expect(
      PriorityWeightsSchema.safeParse({
        exploitation: -1,
        epss: 1,
        cvss: 1,
        assetCriticality: 1,
        exposure: 1,
        remediationAvailability: 1,
        controls: 1,
      }).success,
    ).toBe(false);
    expect(
      PriorityWeightsSchema.safeParse({
        exploitation: 0,
        epss: 0,
        cvss: 0,
        assetCriticality: 0,
        exposure: 0,
        remediationAvailability: 0,
        controls: 0,
      }).success,
    ).toBe(false);
  });

  it("labels missing values and uses documented fallback contributions", () => {
    const result = calculatePriority({});
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.breakdown.find((factor) => factor.factor === "epss")?.missing).toBe(true);
    expect(result.breakdown.find((factor) => factor.factor === "controls")?.normalizedValue).toBe(1);
    expect(calculatePriority({})).toEqual(result);
  });
});

describe("priority weight numeric boundaries", () => {
  it("normalizes very large finite weights without overflow", () => {
    const normalized = normalizePriorityWeights({
      exploitation: Number.MAX_VALUE,
      epss: Number.MAX_VALUE,
      cvss: 0,
      assetCriticality: 0,
      exposure: 0,
      remediationAvailability: 0,
      controls: 0,
    });
    expect(normalized.exploitation).toBe(0.5);
    expect(normalized.epss).toBe(0.5);
    expect(Object.values(normalized).every(Number.isFinite)).toBe(true);
  });
});
