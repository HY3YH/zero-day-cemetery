import { describe, expect, it } from "vitest";

import {
  REMEDIATION_TRANSITIONS,
  InvalidRemediationTransitionError,
  assertRemediationTransition,
  canTransitionRemediation,
  getAllowedRemediationTransitions,
  type RemediationTaskStatus,
} from "../src/index";

const STATUSES: readonly RemediationTaskStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "VERIFYING",
  "VERIFIED",
  "FAILED",
  "CANCELLED",
];

const matrix = STATUSES.flatMap((from) =>
  STATUSES.map((to) => ({
    from,
    to,
    expected: REMEDIATION_TRANSITIONS[from].includes(to),
  })),
);

describe("complete remediation transition matrix", () => {
  it.each(matrix)("$from → $to validity is $expected", ({ from, to, expected }) => {
    expect(canTransitionRemediation(from, to)).toBe(expected);
    expect(getAllowedRemediationTransitions(from)).toEqual(REMEDIATION_TRANSITIONS[from]);

    if (expected) {
      expect(() => assertRemediationTransition(from, to)).not.toThrow();
    } else {
      expect(() => assertRemediationTransition(from, to)).toThrow(InvalidRemediationTransitionError);
    }
  });

  it("contains exactly the documented eight allowed directed transitions", () => {
    expect(matrix.filter((entry) => entry.expected)).toEqual([
      { from: "OPEN", to: "IN_PROGRESS", expected: true },
      { from: "OPEN", to: "CANCELLED", expected: true },
      { from: "IN_PROGRESS", to: "VERIFYING", expected: true },
      { from: "IN_PROGRESS", to: "CANCELLED", expected: true },
      { from: "VERIFYING", to: "VERIFIED", expected: true },
      { from: "VERIFYING", to: "FAILED", expected: true },
      { from: "FAILED", to: "IN_PROGRESS", expected: true },
      { from: "FAILED", to: "CANCELLED", expected: true },
    ]);
  });

  it.each(["VERIFIED", "CANCELLED"] as const)("keeps %s terminal", (status) => {
    expect(getAllowedRemediationTransitions(status)).toEqual([]);
  });
});
