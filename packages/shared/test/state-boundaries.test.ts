import { describe, expect, it } from "vitest";

import {
  ELEVATED_EPSS_THRESHOLD,
  OfficialStateInputSchema,
  ProbabilitySchema,
  cvssSeverityForScore,
  deriveOfficialState,
} from "../src/index";

describe("CVSS severity boundary classification", () => {
  it.each([
    [null, "UNKNOWN"],
    [undefined, "UNKNOWN"],
    [0, "NONE"],
    [0.1, "LOW"],
    [3.9, "LOW"],
    [4.0, "MEDIUM"],
    [6.9, "MEDIUM"],
    [7.0, "HIGH"],
    [8.9, "HIGH"],
    [9.0, "CRITICAL"],
    [10.0, "CRITICAL"],
  ] as const)("classifies %s as %s", (score, expected) => {
    expect(cvssSeverityForScore(score)).toBe(expected);
  });

  it.each([-0.01, 10.01, Number.POSITIVE_INFINITY, Number.NaN])(
    "rejects invalid CVSS value %s",
    (score) => expect(() => cvssSeverityForScore(score)).toThrow(),
  );
});

describe("EPSS boundary behavior", () => {
  it.each([
    [0, "DORMANT"],
    [ELEVATED_EPSS_THRESHOLD - 0.0001, "DORMANT"],
    [ELEVATED_EPSS_THRESHOLD, "WATCHLIST"],
    [ELEVATED_EPSS_THRESHOLD + 0.0001, "WATCHLIST"],
    [1, "WATCHLIST"],
    [null, "DORMANT"],
  ] as const)("maps EPSS %s to %s without claiming exploitation", (epss, expected) => {
    const result = deriveOfficialState({ epss });
    expect(result).toBe(expected);
    expect(result).not.toBe("KNOWN_EXPLOITED");
  });

  it.each([-0.0001, 1.0001, Number.POSITIVE_INFINITY, Number.NaN])(
    "rejects invalid EPSS probability %s",
    (epss) => expect(ProbabilitySchema.safeParse(epss).success).toBe(false),
  );
});

describe("exploitation-evidence truth table", () => {
  it.each([
    [false, "NONE", "DORMANT"],
    [false, "SUSPECTED", "WATCHLIST"],
    [false, "CONFIRMED", "KNOWN_EXPLOITED"],
    [true, "NONE", "KNOWN_EXPLOITED"],
    [true, "SUSPECTED", "KNOWN_EXPLOITED"],
    [true, "CONFIRMED", "KNOWN_EXPLOITED"],
  ] as const)("KEV=%s and evidence=%s produces %s", (isKev, exploitationEvidence, expected) => {
    expect(deriveOfficialState({ isKev, exploitationEvidence })).toBe(expected);
  });

  it("keeps remediation lifecycle precedence over exploitation evidence", () => {
    expect(deriveOfficialState({ isKev: true, remediationStatuses: ["IN_PROGRESS"] })).toBe("REMEDIATION_IN_PROGRESS");
    expect(deriveOfficialState({ isKev: true, remediationStatuses: ["FAILED"] })).toBe("REOPENED");
    expect(deriveOfficialState({
      isKev: true,
      remediationStatuses: ["VERIFIED"],
      allActiveAssignmentsAddressed: true,
    })).toBe("REMEDIATED");
  });

  it("rejects unknown fields at the state trust boundary", () => {
    expect(OfficialStateInputSchema.safeParse({ isKev: false, attackerControlled: true }).success).toBe(false);
  });
});
