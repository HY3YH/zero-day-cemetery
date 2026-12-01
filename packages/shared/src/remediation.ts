import { z } from "zod";

import {
  RemediationTaskStatusSchema,
  type RemediationTaskStatus,
} from "./schemas.js";

export const REMEDIATION_TRANSITIONS: Readonly<
  Record<RemediationTaskStatus, readonly RemediationTaskStatus[]>
> = Object.freeze({
  OPEN: Object.freeze(["IN_PROGRESS", "CANCELLED"] as const),
  IN_PROGRESS: Object.freeze(["VERIFYING", "CANCELLED"] as const),
  VERIFYING: Object.freeze(["VERIFIED", "FAILED"] as const),
  VERIFIED: Object.freeze([] as const),
  FAILED: Object.freeze(["IN_PROGRESS", "CANCELLED"] as const),
  CANCELLED: Object.freeze([] as const),
});

export const RemediationTransitionSchema = z
  .object({
    from: RemediationTaskStatusSchema,
    to: RemediationTaskStatusSchema,
  })
  .strict();
export type RemediationTransition = z.infer<typeof RemediationTransitionSchema>;

export interface RemediationTransitionValidation {
  readonly valid: boolean;
  readonly from: RemediationTaskStatus;
  readonly to: RemediationTaskStatus;
  readonly allowed: readonly RemediationTaskStatus[];
  readonly reason: string;
}

export function getAllowedRemediationTransitions(
  status: RemediationTaskStatus,
): readonly RemediationTaskStatus[] {
  const validated = RemediationTaskStatusSchema.parse(status);
  return [...REMEDIATION_TRANSITIONS[validated]];
}

export function validateRemediationTransition(
  from: RemediationTaskStatus,
  to: RemediationTaskStatus,
): RemediationTransitionValidation {
  const transition = RemediationTransitionSchema.parse({ from, to });
  const allowed = getAllowedRemediationTransitions(transition.from);
  const valid = allowed.includes(transition.to);

  return {
    valid,
    from: transition.from,
    to: transition.to,
    allowed,
    reason: valid
      ? `${transition.from} may transition to ${transition.to}`
      : `${transition.from} may only transition to ${allowed.join(", ") || "no further state"}`,
  };
}

export function canTransitionRemediation(
  from: RemediationTaskStatus,
  to: RemediationTaskStatus,
): boolean {
  return validateRemediationTransition(from, to).valid;
}

export class InvalidRemediationTransitionError extends Error {
  readonly from: RemediationTaskStatus;
  readonly to: RemediationTaskStatus;
  readonly allowed: readonly RemediationTaskStatus[];

  constructor(validation: RemediationTransitionValidation) {
    super(validation.reason);
    this.name = "InvalidRemediationTransitionError";
    this.from = validation.from;
    this.to = validation.to;
    this.allowed = validation.allowed;
  }
}

export function assertRemediationTransition(
  from: RemediationTaskStatus,
  to: RemediationTaskStatus,
): void {
  const validation = validateRemediationTransition(from, to);
  if (!validation.valid) throw new InvalidRemediationTransitionError(validation);
}

export function requiredVerificationOutcome(
  target: RemediationTaskStatus,
): "PASS" | "FAIL" | null {
  const validated = RemediationTaskStatusSchema.parse(target);
  if (validated === "VERIFIED") return "PASS";
  if (validated === "FAILED") return "FAIL";
  return null;
}
