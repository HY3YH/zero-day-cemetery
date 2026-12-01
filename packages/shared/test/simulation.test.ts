import { describe, expect, it } from "vitest";

import {
  HYPOTHETICAL_SIMULATION_LABEL,
  OutbreakSimulationInputSchema,
  simulateOutbreak,
} from "../src/index";

const INPUT = {
  vulnerabilityId: "CVE-2026-1234",
  environment: "SYNTHETIC" as const,
  priority: 82,
  patchDelayDays: 20,
  exposure: "INTERNET" as const,
  businessCriticality: 5,
  compensatingControls: [],
  remediationStrategy: "PATCH_AND_ISOLATE" as const,
  affectedSystems: [
    { id: "synthetic-system-1", name: "Synthetic checkout" },
    { id: "synthetic-system-2", name: "Synthetic API" },
  ],
  horizonDays: 30,
};

describe("safe outbreak simulation", () => {
  it("is deterministic and includes a defensive alternative trajectory", () => {
    const first = simulateOutbreak(INPUT);
    const second = simulateOutbreak(INPUT);

    expect(first).toEqual(second);
    expect(first.label).toBe(HYPOTHETICAL_SIMULATION_LABEL);
    expect(first.affectedSystems).toHaveLength(2);
    expect(first.baseline.trajectory).toHaveLength(30);
    expect(first.alternative.trajectory).toHaveLength(30);
    expect(first.alternative.accumulatedExposure).toBeLessThan(first.baseline.accumulatedExposure);
    expect(first.alternative.estimatedRemediationDays).toBeLessThan(
      first.baseline.estimatedRemediationDays,
    );
  });

  it("uses exposure language and never claims a breach", () => {
    const serialized = JSON.stringify(simulateOutbreak(INPUT)).toLowerCase();
    expect(serialized).toContain("simulated");
    expect(serialized).not.toContain("breach occurred");
    expect(serialized).not.toContain("system compromised");
  });

  it("only permits local-record or synthetic environments", () => {
    expect(
      OutbreakSimulationInputSchema.safeParse({
        ...INPUT,
        environment: "REMOTE_SCAN",
      }).success,
    ).toBe(false);
  });
});
