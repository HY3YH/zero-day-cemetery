/**
 * Property-based tests (fast-check) for the pure domain logic in @zdc/shared.
 *
 * Every fc.assert call uses the fixed PBT parameters below, so each run generates the
 * same inputs (tech steering: deterministic tests only). On failure, fast-check prints
 * the shrunk counterexample together with the seed and path needed to replay it.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  ASSIGNMENT_STATUSES,
  CONTROL_KINDS,
  CVSS_SEVERITIES,
  DEFAULT_PRIORITY_WEIGHTS,
  EXPLOITATION_EVIDENCE_LEVELS,
  EXPOSURE_LEVELS,
  InvalidRemediationTransitionError,
  PriorityWeightsSchema,
  REMEDIATION_STRATEGIES,
  REMEDIATION_TASK_STATUSES,
  REMEDIATION_TRANSITIONS,
  SIMULATION_ENVIRONMENTS,
  assertRemediationTransition,
  calculatePriority,
  canTransitionRemediation,
  deriveOfficialState,
  findDuplicateCveIds,
  generateSyntheticDataset,
  getAllowedRemediationTransitions,
  normalizePriorityWeights,
  simulateOutbreak,
  type AssignmentStatus,
  type ExploitationEvidenceLevel,
  type ExposureLevel,
  type OfficialState,
  type OutbreakSimulationInput,
  type PartialPriorityWeights,
  type PriorityInput,
  type RemediationTaskStatus,
} from "../src/index";
import { makeAffectedAsset } from "./fixtures";

const PBT = { seed: 2026, numRuns: 300 } as const;

const cvssArb = fc.double({ min: 0, max: 10, noNaN: true });
const probabilityArb = fc.double({ min: 0, max: 1, noNaN: true });

// P1 — R4.6: "The system shall never label a vulnerability known-exploited from CVSS or
// EPSS alone." KNOWN_EXPLOITED requires CISA KEV membership or CONFIRMED evidence.
describe("P1 (R4.6) official state never infers exploitation from CVSS, EPSS, or exposure", () => {
  // Non-evidence signals, including a claimed severity label that may disagree with CVSS.
  const riskSignalsArb = fc.record({
    cvss: fc.option(cvssArb, { nil: null }),
    epss: fc.option(probabilityArb, { nil: null }),
    maxExposure: fc.option(fc.constantFrom(...EXPOSURE_LEVELS), { nil: null }),
    severity: fc.option(fc.constantFrom(...CVSS_SEVERITIES), { nil: undefined }),
  });

  it("never returns KNOWN_EXPLOITED without KEV membership or CONFIRMED evidence", () => {
    const reached = new Set<OfficialState>();
    fc.assert(
      fc.property(riskSignalsArb, fc.constantFrom("NONE", "SUSPECTED"), (signals, exploitationEvidence) => {
        const state = deriveOfficialState({
          ...signals,
          isKev: false,
          exploitationEvidence,
          remediationStatuses: [],
        });
        expect(state).not.toBe("KNOWN_EXPLOITED");
        expect(["DORMANT", "WATCHLIST", "CRITICAL"]).toContain(state);
        reached.add(state);
      }),
      PBT,
    );
    // Non-vacuity: the inputs reached every non-exploited state, including CRITICAL (high
    // severity on an internet-exposed asset) and WATCHLIST (SUSPECTED or EPSS >= 0.1).
    expect([...reached].sort()).toEqual(["CRITICAL", "DORMANT", "WATCHLIST"]);
  });

  it("returns KNOWN_EXPLOITED only with KEV membership or CONFIRMED evidence, for any task history", () => {
    fc.assert(
      fc.property(
        riskSignalsArb,
        fc.boolean(),
        fc.constantFrom(...EXPLOITATION_EVIDENCE_LEVELS),
        fc.array(fc.constantFrom(...REMEDIATION_TASK_STATUSES), { maxLength: 4 }),
        fc.boolean(),
        (signals, isKev, exploitationEvidence, remediationStatuses, allActiveAssignmentsAddressed) => {
          const state = deriveOfficialState({
            ...signals,
            isKev,
            exploitationEvidence,
            remediationStatuses,
            allActiveAssignmentsAddressed,
          });
          if (!isKev && exploitationEvidence !== "CONFIRMED") {
            expect(state).not.toBe("KNOWN_EXPLOITED");
          }
        },
      ),
      PBT,
    );
  });

  it("returns KNOWN_EXPLOITED for KEV membership whenever no remediation task exists", () => {
    fc.assert(
      fc.property(
        riskSignalsArb,
        fc.constantFrom(...EXPLOITATION_EVIDENCE_LEVELS),
        (signals, exploitationEvidence) => {
          const state = deriveOfficialState({
            ...signals,
            isKev: true,
            exploitationEvidence,
            remediationStatuses: [],
          });
          expect(state).toBe("KNOWN_EXPLOITED");
        },
      ),
      PBT,
    );
  });
});

// P2 — R6.2: "Valid lifecycle transitions shall be enforced by a shared state machine."
// R6.3: "Verification success shall permit remediation; verification failure shall reopen
// the vulnerability."
describe("P2 (R6.2/R6.3) remediation lifecycle state machine", () => {
  // Documented lifecycle (8 allowed directed transitions), written independently of
  // REMEDIATION_TRANSITIONS so the property is not checked against itself only.
  const DOCUMENTED_TRANSITIONS: Readonly<
    Record<RemediationTaskStatus, readonly RemediationTaskStatus[]>
  > = {
    OPEN: ["IN_PROGRESS", "CANCELLED"],
    IN_PROGRESS: ["VERIFYING", "CANCELLED"],
    VERIFYING: ["VERIFIED", "FAILED"],
    VERIFIED: [],
    FAILED: ["IN_PROGRESS", "CANCELLED"],
    CANCELLED: [],
  };
  // Official state for a single task on a record with no KEV flag, no evidence, and every
  // active assignment addressed.
  const STATE_WITH_SINGLE_TASK: Readonly<Record<RemediationTaskStatus, OfficialState>> = {
    OPEN: "REMEDIATION_IN_PROGRESS",
    IN_PROGRESS: "REMEDIATION_IN_PROGRESS",
    VERIFYING: "REMEDIATION_IN_PROGRESS",
    VERIFIED: "REMEDIATED",
    FAILED: "REOPENED",
    CANCELLED: "DORMANT",
  };
  const statusArb = fc.constantFrom(...REMEDIATION_TASK_STATUSES);

  it("random walks from OPEN over allowed transitions only visit valid statuses", () => {
    const choicesArb = fc.array(fc.nat({ max: 1_000 }), { maxLength: 40, size: "max" });
    const visited = new Set<RemediationTaskStatus>(["OPEN"]);
    fc.assert(
      fc.property(choicesArb, (choices) => {
        let current: RemediationTaskStatus = "OPEN";
        for (const choice of choices) {
          const allowed = getAllowedRemediationTransitions(current);
          if (allowed.length === 0) {
            // Only terminal statuses may end a walk.
            expect(["VERIFIED", "CANCELLED"]).toContain(current);
            break;
          }
          const from: RemediationTaskStatus = current;
          const next = allowed[choice % allowed.length];
          if (next === undefined) throw new Error("Choice index outside the allowed transitions");

          expect(REMEDIATION_TASK_STATUSES).toContain(next);
          expect(canTransitionRemediation(from, next)).toBe(true);
          expect(() => assertRemediationTransition(from, next)).not.toThrow();
          // A verification outcome can only be recorded from VERIFYING.
          if (next === "VERIFIED" || next === "FAILED") expect(from).toBe("VERIFYING");
          // Success permits REMEDIATED; failure reopens the vulnerability.
          expect(
            deriveOfficialState({ remediationStatuses: [next], allActiveAssignmentsAddressed: true }),
          ).toBe(STATE_WITH_SINGLE_TASK[next]);
          visited.add(next);
          current = next;
        }
      }),
      PBT,
    );
    // Non-vacuity: the walks reached every status, including both terminal ones and FAILED.
    expect([...visited].sort()).toEqual([...REMEDIATION_TASK_STATUSES].sort());
  });

  it("canTransitionRemediation agrees with the transition table for random pairs", () => {
    fc.assert(
      fc.property(statusArb, statusArb, (from, to) => {
        const expected = DOCUMENTED_TRANSITIONS[from].includes(to);
        expect(REMEDIATION_TRANSITIONS[from].includes(to)).toBe(expected);
        expect(canTransitionRemediation(from, to)).toBe(expected);
        if (expected) {
          expect(() => assertRemediationTransition(from, to)).not.toThrow();
        } else {
          expect(() => assertRemediationTransition(from, to)).toThrow(
            InvalidRemediationTransitionError,
          );
        }
      }),
      PBT,
    );
  });

  it("VERIFIED and CANCELLED have no outgoing transitions", () => {
    fc.assert(
      fc.property(fc.constantFrom("VERIFIED", "CANCELLED"), statusArb, (terminal, to) => {
        expect(getAllowedRemediationTransitions(terminal)).toEqual([]);
        expect(canTransitionRemediation(terminal, to)).toBe(false);
        expect(() => assertRemediationTransition(terminal, to)).toThrow(
          InvalidRemediationTransitionError,
        );
      }),
      PBT,
    );
  });
});

// Shared generators for the priority properties (P3, P4).
interface AssetSpec {
  readonly criticality: number;
  readonly exposure: ExposureLevel;
  readonly status: AssignmentStatus;
  readonly controls: readonly { readonly effectiveness: number; readonly active: boolean }[];
}

interface PrioritySpec {
  readonly isKev: boolean;
  readonly exploitationEvidence: ExploitationEvidenceLevel;
  readonly epss: number | null;
  readonly cvss: number | null;
  readonly assets: readonly AssetSpec[];
  readonly remediationAvailable: boolean | null;
}

const assetSpecArb: fc.Arbitrary<AssetSpec> = fc.record({
  criticality: fc.integer({ min: 1, max: 5 }),
  exposure: fc.constantFrom(...EXPOSURE_LEVELS),
  status: fc.constantFrom(...ASSIGNMENT_STATUSES),
  controls: fc.array(fc.record({ effectiveness: probabilityArb, active: fc.boolean() }), {
    maxLength: 3,
  }),
});

function prioritySpecArb(minAssets = 0): fc.Arbitrary<PrioritySpec> {
  return fc.record({
    isKev: fc.boolean(),
    exploitationEvidence: fc.constantFrom(...EXPLOITATION_EVIDENCE_LEVELS),
    epss: fc.option(probabilityArb, { nil: null }),
    cvss: fc.option(cvssArb, { nil: null }),
    assets: fc.array(assetSpecArb, { minLength: minAssets, maxLength: 4 }),
    remediationAvailable: fc.option(fc.boolean(), { nil: null }),
  });
}

function toPriorityInput(spec: PrioritySpec): PriorityInput {
  return {
    isKev: spec.isKev,
    exploitationEvidence: spec.exploitationEvidence,
    epss: spec.epss,
    cvss: spec.cvss,
    remediationAvailable: spec.remediationAvailable,
    affectedAssets: spec.assets.map((asset, index) =>
      makeAffectedAsset({
        assignmentId: `assignment-${index + 1}`,
        assetId: `asset-${index + 1}`,
        criticality: asset.criticality,
        exposure: asset.exposure,
        status: asset.status,
        controls: asset.controls.map((control, controlIndex) => ({
          id: `control-${index + 1}-${controlIndex + 1}`,
          name: "Synthetic compensating control",
          kind: "NETWORK_ISOLATION",
          effectiveness: control.effectiveness,
          active: control.active,
        })),
      }),
    ),
  };
}

function scoreOf(spec: PrioritySpec, weights: PartialPriorityWeights): number {
  return calculatePriority(toPriorityInput(spec), weights).score;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

// Nonnegative finite weights: Settings-range integers (0–1000) or any double up to
// Number.MAX_VALUE, which includes subnormal and very large values.
const weightArb = fc.oneof(
  fc.integer({ min: 0, max: 1_000 }),
  fc.double({ min: 0, max: Number.MAX_VALUE, noNaN: true }),
);
const weightsArb = fc
  .record({
    exploitation: weightArb,
    epss: weightArb,
    cvss: weightArb,
    assetCriticality: weightArb,
    exposure: weightArb,
    remediationAvailability: weightArb,
    controls: weightArb,
  })
  .filter((weights) => Object.values(weights).some((weight) => weight > 0));

// P3 — R5.2: "Users shall configure nonnegative weights; the server shall normalize them."
// R5.3: "Output shall include a 0–100 internal priority, category, and contribution for
// every factor."
describe("P3 (R5.2/R5.3) weight normalization and score bounds", () => {
  // Rounding in calculatePriority: the score is rounded to 2 decimals (±0.005), each of
  // the 7 contributions to 4 decimals (±0.00005 each), and the score is summed from
  // breakdown values already rounded to 6 (value) and 8 (weight) decimals (< 0.0001 total).
  const CONTRIBUTION_SUM_TOLERANCE = 0.005 + 7 * 0.00005 + 0.0001;

  it("keeps the score in [0, 100], normalizes weights to sum 1, and sums contributions to the score", () => {
    fc.assert(
      fc.property(prioritySpecArb(), weightsArb, (spec, weights) => {
        const normalized = normalizePriorityWeights(weights);
        const result = calculatePriority(toPriorityInput(spec), weights);

        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(100);
        expect(Math.abs(sum(Object.values(normalized)) - 1)).toBeLessThanOrEqual(1e-9);
        expect(result.weights).toStrictEqual(normalized);
        expect(result.breakdown).toHaveLength(7);
        const contributions = sum(result.breakdown.map((factor) => factor.weightedContribution));
        expect(Math.abs(contributions - result.score)).toBeLessThanOrEqual(
          CONTRIBUTION_SUM_TOLERANCE,
        );
      }),
      PBT,
    );
  });

  it("rejects all-zero weights, including negative zero", () => {
    const zeroArb = fc.constantFrom(0, -0);
    const allZeroWeightsArb = fc.record({
      exploitation: zeroArb,
      epss: zeroArb,
      cvss: zeroArb,
      assetCriticality: zeroArb,
      exposure: zeroArb,
      remediationAvailability: zeroArb,
      controls: zeroArb,
    });
    fc.assert(
      fc.property(prioritySpecArb(), allZeroWeightsArb, (spec, zeros) => {
        expect(PriorityWeightsSchema.safeParse(zeros).success).toBe(false);
        expect(() => normalizePriorityWeights(zeros)).toThrow();
        expect(() => calculatePriority(toPriorityInput(spec), zeros)).toThrow();
      }),
      PBT,
    );
  });
});

// P4 — R5.1: "The engine shall consider KEV/known exploitation, EPSS, CVSS, asset
// criticality, internet exposure, ..." Raising one factor (others fixed) never lowers the score.
describe("P4 (R5.1) priority never decreases when a single risk factor rises", () => {
  const EXPOSURE_RANK: Readonly<Record<ExposureLevel, number>> = {
    INTERNAL: 0,
    LIMITED: 1,
    INTERNET: 2,
  };
  // Default weights or arbitrary valid weights; monotonicity must hold for both.
  const anyWeightsArb = fc.oneof(fc.constant(DEFAULT_PRIORITY_WEIGHTS), weightsArb);

  function withAsset(spec: PrioritySpec, index: number, patch: Partial<AssetSpec>): PrioritySpec {
    return {
      ...spec,
      assets: spec.assets.map((asset, assetIndex) =>
        assetIndex === index ? { ...asset, ...patch } : asset,
      ),
    };
  }

  // Asserts the property and reports whether the raised factor strictly increased the
  // score. Each test also requires at least one strict increase (non-vacuity), so it
  // cannot pass only because the generated factor never mattered.
  function expectNotLower(
    higher: PrioritySpec,
    lower: PrioritySpec,
    weights: PartialPriorityWeights,
  ): boolean {
    const higherScore = scoreOf(higher, weights);
    const lowerScore = scoreOf(lower, weights);
    expect(higherScore).toBeGreaterThanOrEqual(lowerScore);
    return higherScore > lowerScore;
  }

  it("raising EPSS never lowers the score (missing EPSS ranks lowest)", () => {
    let strictIncreases = 0;
    fc.assert(
      fc.property(
        prioritySpecArb(),
        anyWeightsArb,
        fc.option(probabilityArb, { nil: null }),
        probabilityArb,
        (spec, weights, a, b) => {
          const low = a === null ? null : Math.min(a, b);
          const high = a === null ? b : Math.max(a, b);
          if (expectNotLower({ ...spec, epss: high }, { ...spec, epss: low }, weights)) {
            strictIncreases += 1;
          }
        },
      ),
      PBT,
    );
    expect(strictIncreases).toBeGreaterThan(0);
  });

  it("raising CVSS never lowers the score (missing CVSS ranks lowest)", () => {
    let strictIncreases = 0;
    fc.assert(
      fc.property(
        prioritySpecArb(),
        anyWeightsArb,
        fc.option(cvssArb, { nil: null }),
        cvssArb,
        (spec, weights, a, b) => {
          const low = a === null ? null : Math.min(a, b);
          const high = a === null ? b : Math.max(a, b);
          if (expectNotLower({ ...spec, cvss: high }, { ...spec, cvss: low }, weights)) {
            strictIncreases += 1;
          }
        },
      ),
      PBT,
    );
    expect(strictIncreases).toBeGreaterThan(0);
  });

  it("raising one asset's criticality never lowers the score", () => {
    let strictIncreases = 0;
    fc.assert(
      fc.property(
        prioritySpecArb(1),
        anyWeightsArb,
        fc.nat(),
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 5 }),
        (spec, weights, pick, a, b) => {
          const index = pick % spec.assets.length;
          const lower = withAsset(spec, index, { criticality: Math.min(a, b) });
          const higher = withAsset(spec, index, { criticality: Math.max(a, b) });
          if (expectNotLower(higher, lower, weights)) strictIncreases += 1;
        },
      ),
      PBT,
    );
    expect(strictIncreases).toBeGreaterThan(0);
  });

  it("raising one asset's exposure (INTERNAL < LIMITED < INTERNET) never lowers the score", () => {
    const exposureArb = fc.constantFrom(...EXPOSURE_LEVELS);
    let strictIncreases = 0;
    fc.assert(
      fc.property(
        prioritySpecArb(1),
        anyWeightsArb,
        fc.nat(),
        exposureArb,
        exposureArb,
        (spec, weights, pick, a, b) => {
          const index = pick % spec.assets.length;
          const low = EXPOSURE_RANK[a] <= EXPOSURE_RANK[b] ? a : b;
          const high = low === a ? b : a;
          const lower = withAsset(spec, index, { exposure: low });
          const higher = withAsset(spec, index, { exposure: high });
          if (expectNotLower(higher, lower, weights)) strictIncreases += 1;
        },
      ),
      PBT,
    );
    expect(strictIncreases).toBeGreaterThan(0);
  });

  it("adding KEV membership never lowers the score", () => {
    let strictIncreases = 0;
    fc.assert(
      fc.property(prioritySpecArb(), anyWeightsArb, (spec, weights) => {
        if (expectNotLower({ ...spec, isKev: true }, { ...spec, isKev: false }, weights)) {
          strictIncreases += 1;
        }
      }),
      PBT,
    );
    expect(strictIncreases).toBeGreaterThan(0);
  });
});

// P5 — R2.3: "A pure deterministic function shall produce identical output for identical
// input." R2.5: "Every simulator result shall be labeled 'Hypothetical simulation — not
// exploitation evidence.'"
describe("P5 (R2.3/R2.5) outbreak simulation is deterministic and labeled hypothetical", () => {
  const cveIdArb = fc
    .tuple(fc.integer({ min: 1_999, max: 2_030 }), fc.integer({ min: 1_000, max: 9_999_999 }))
    .map(([year, sequence]) => `CVE-${year}-${sequence}`);
  const controlsArb = fc
    .array(
      fc.record({
        kind: fc.constantFrom(...CONTROL_KINDS),
        effectiveness: probabilityArb,
        active: fc.boolean(),
      }),
      { maxLength: 4 },
    )
    .map((controls) =>
      controls.map((control, index) => ({
        id: `synthetic-control-${index + 1}`,
        name: `Synthetic control ${index + 1}`,
        ...control,
      })),
    );
  const simulationInputArb: fc.Arbitrary<OutbreakSimulationInput> = fc
    .record({
      vulnerabilityId: cveIdArb,
      environment: fc.constantFrom(...SIMULATION_ENVIRONMENTS),
      priority: fc.double({ min: 0, max: 100, noNaN: true }),
      patchDelayDays: fc.integer({ min: 0, max: 365 }),
      exposure: fc.constantFrom(...EXPOSURE_LEVELS),
      businessCriticality: fc.integer({ min: 1, max: 5 }),
      compensatingControls: controlsArb,
      remediationStrategy: fc.constantFrom(...REMEDIATION_STRATEGIES),
      systemCount: fc.integer({ min: 1, max: 500 }),
      horizonDays: fc.option(fc.integer({ min: 1, max: 400 }), { nil: undefined }),
    })
    .map(({ systemCount, ...input }) => ({
      ...input,
      affectedSystems: Array.from({ length: systemCount }, (_, index) => ({
        id: `synthetic-system-${index + 1}`,
        name: `Synthetic system ${index + 1}`,
      })),
    }));

  it("returns deep-equal output for identical input, the exact label, and finite nonnegative exposure", () => {
    fc.assert(
      fc.property(simulationInputArb, (input) => {
        const first = simulateOutbreak(input);
        const second = simulateOutbreak(structuredClone(input));

        expect(second).toStrictEqual(first);
        expect(first.label).toBe("Hypothetical simulation — not exploitation evidence.");
        const exposureValues = [
          ...[first.baseline, first.alternative].flatMap((outcome) => [
            outcome.exposureModifier,
            outcome.accumulatedExposure,
            ...outcome.trajectory.flatMap((point) => [point.dailyExposure, point.cumulativeExposure]),
          ]),
          first.comparison.exposureReduction,
          first.comparison.exposureReductionPercent,
        ];
        expect(exposureValues.filter((value) => !Number.isFinite(value) || value < 0)).toEqual([]);
      }),
      PBT,
    );
  }, 30_000);
});

// P6 — R10.3: "Test fixtures shall include at least 200 labeled synthetic
// vulnerability/asset combinations."
describe("P6 (R10.3) synthetic datasets have unique CVE IDs and synthetic provenance", () => {
  it("yields unique CVE IDs and only synthetic-seed provenance for counts 200–260 and any seed", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 200, max: 260 }),
        fc.integer({ min: 0, max: 4_294_967_295 }),
        (count, seed) => {
          const dataset = generateSyntheticDataset({ count, seed });
          const ids = dataset.vulnerabilities.map((vulnerability) => vulnerability.id);

          expect(ids).toHaveLength(count);
          expect(new Set(ids).size).toBe(count);
          expect(findDuplicateCveIds(ids)).toEqual([]);
          expect(dataset.provenance).toBe("synthetic-seed");
          const records = [...dataset.vulnerabilities, ...dataset.assets];
          const mislabeled = records.filter(
            (record) =>
              record.provenance.length === 0 ||
              record.provenance.some((entry) => entry.kind !== "synthetic-seed"),
          );
          expect(mislabeled.map((record) => record.id)).toEqual([]);
          expect(
            dataset.combinations.filter((combination) => combination.provenance !== "synthetic-seed"),
          ).toEqual([]);
        },
      ),
      PBT,
    );
  }, 60_000);
});
