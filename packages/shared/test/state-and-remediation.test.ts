import { describe, expect, it } from "vitest";

import {
  InvalidRemediationTransitionError,
  RemediationTaskSchema,
  assertRemediationTransition,
  canTransitionRemediation,
  cvssSeverityForScore,
  deriveOfficialState,
  deriveOfficialStateFromVulnerability,
  getAllowedRemediationTransitions,
  requiredVerificationOutcome,
} from "../src/index";
import { SYNTHETIC_TIMESTAMP, makeAffectedAsset, makeVulnerability } from "./fixtures";

describe("official-state derivation", () => {
  it("classifies CISA KEV membership as known exploited", () => {
    expect(deriveOfficialState({ isKev: true })).toBe("KNOWN_EXPLOITED");
  });

  it("never infers known exploitation from CVSS or EPSS alone", () => {
    expect(
      deriveOfficialState({
        cvss: 10,
        epss: 0.99,
        maxExposure: "INTERNET",
      }),
    ).toBe("CRITICAL");
    expect(deriveOfficialState({ cvss: 10, epss: 0.99 })).toBe("WATCHLIST");
  });

  it("applies remediation precedence", () => {
    expect(
      deriveOfficialState({
        isKev: true,
        remediationStatuses: ["IN_PROGRESS"],
      }),
    ).toBe("REMEDIATION_IN_PROGRESS");
    expect(
      deriveOfficialState({
        isKev: true,
        remediationStatuses: ["FAILED"],
      }),
    ).toBe("REOPENED");
    expect(
      deriveOfficialState({
        remediationStatuses: ["VERIFIED"],
        allActiveAssignmentsAddressed: true,
      }),
    ).toBe("REMEDIATED");
  });

  it("maps valid CVSS boundaries to severity", () => {
    expect(cvssSeverityForScore(0)).toBe("NONE");
    expect(cvssSeverityForScore(3.9)).toBe("LOW");
    expect(cvssSeverityForScore(4)).toBe("MEDIUM");
    expect(cvssSeverityForScore(7)).toBe("HIGH");
    expect(cvssSeverityForScore(9)).toBe("CRITICAL");
  });
});

describe("remediation transition state machine", () => {
  it("allows the verification success and failure paths", () => {
    expect(canTransitionRemediation("OPEN", "IN_PROGRESS")).toBe(true);
    expect(canTransitionRemediation("IN_PROGRESS", "VERIFYING")).toBe(true);
    expect(canTransitionRemediation("VERIFYING", "VERIFIED")).toBe(true);
    expect(canTransitionRemediation("VERIFYING", "FAILED")).toBe(true);
    expect(requiredVerificationOutcome("VERIFIED")).toBe("PASS");
    expect(requiredVerificationOutcome("FAILED")).toBe("FAIL");
  });

  it("rejects skipped and terminal transitions", () => {
    expect(canTransitionRemediation("OPEN", "VERIFIED")).toBe(false);
    expect(getAllowedRemediationTransitions("VERIFIED")).toEqual([]);
    expect(() => assertRemediationTransition("VERIFIED", "IN_PROGRESS")).toThrow(
      InvalidRemediationTransitionError,
    );
  });
});

describe("derived-state evidence integrity", () => {
  it("derives severity from CVSS when supplied severity is UNKNOWN", () => {
    expect(
      deriveOfficialState({
        cvss: 9.8,
        severity: "UNKNOWN",
        maxExposure: "INTERNET",
      }),
    ).toBe("CRITICAL");
  });

  it("requires a verified task linked to every remediated assignment", () => {
    const assignment = makeAffectedAsset({ status: "REMEDIATED" });
    const vulnerability = makeVulnerability({ affectedAssets: [assignment] });
    const verifiedTask = {
      id: "task-1",
      vulnerabilityId: vulnerability.id,
      assetId: assignment.assetId,
      assignmentId: assignment.assignmentId,
      title: "Apply synthetic fix",
      owner: "Synthetic Operations",
      dueAt: SYNTHETIC_TIMESTAMP,
      status: "VERIFIED" as const,
      verificationEvidence: [
        {
          id: "evidence-1",
          kind: "VERSION_CHECK" as const,
          outcome: "PASS" as const,
          summary: "Synthetic version check passed.",
          recordedAt: SYNTHETIC_TIMESTAMP,
          recordedBy: "Synthetic Verifier",
        },
      ],
      createdAt: SYNTHETIC_TIMESTAMP,
      updatedAt: SYNTHETIC_TIMESTAMP,
    };

    expect(deriveOfficialStateFromVulnerability(vulnerability, [verifiedTask])).toBe("REMEDIATED");
    expect(
      deriveOfficialStateFromVulnerability(vulnerability, [
        { ...verifiedTask, assignmentId: "unrelated-assignment" },
      ]),
    ).not.toBe("REMEDIATED");
  });

  it("requires terminal status to match the latest verification evidence", () => {
    expect(
      RemediationTaskSchema.safeParse({
        id: "task-1",
        vulnerabilityId: "CVE-2026-1000",
        assetId: "asset-1",
        assignmentId: "assignment-1",
        title: "Verify synthetic remediation",
        owner: "Synthetic Operations",
        dueAt: SYNTHETIC_TIMESTAMP,
        status: "VERIFIED",
        verificationEvidence: [
          {
            id: "evidence-pass",
            kind: "VERSION_CHECK",
            outcome: "PASS",
            summary: "Initial check passed.",
            recordedAt: "2026-01-01T00:00:00.000Z",
            recordedBy: "Synthetic Verifier",
          },
          {
            id: "evidence-fail",
            kind: "VERSION_CHECK",
            outcome: "FAIL",
            summary: "Later check failed.",
            recordedAt: "2026-01-02T00:00:00.000Z",
            recordedBy: "Synthetic Verifier",
          },
        ],
        createdAt: SYNTHETIC_TIMESTAMP,
        updatedAt: "2026-01-02T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });
});
