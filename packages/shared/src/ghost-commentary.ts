import { z } from "zod";

import { CveIdSchema } from "./cve.js";
import { OfficialStateSchema } from "./schemas.js";

export const GhostCommentaryInputSchema = z
  .object({
    enabled: z.boolean(),
    vulnerabilityId: CveIdSchema,
    priority: z.number().finite().min(0).max(100),
    officialState: OfficialStateSchema,
    overdueTaskCount: z.number().int().nonnegative().default(0),
    maxOverdueDays: z.number().int().nonnegative().default(0),
    missingEvidence: z.array(z.string().min(1).max(160)).max(50).default([]),
  })
  .strict();
export type GhostCommentaryInput = z.input<typeof GhostCommentaryInputSchema>;

export const GhostCommentaryResultSchema = z
  .object({
    enabled: z.boolean(),
    context: z.enum(["REMEDIATED", "OVERDUE", "MISSING_EVIDENCE", "HIGH_PRIORITY", "ROUTINE"]),
    commentary: z.string().max(500).nullable(),
    operationalSummary: z.string().min(1).max(1_000),
  })
  .strict();
export type GhostCommentaryResult = z.infer<typeof GhostCommentaryResultSchema>;

const COMMENTARY = {
  REMEDIATED: [
    "This grave can rest quietly while the verification record keeps watch.",
    "The resident ghost has accepted the patch notes and returned to its crypt.",
  ],
  OVERDUE: [
    "A polite ghost has filed another reminder with the remediation queue.",
    "The cemetery clock is chiming; this task needs an owner’s attention.",
  ],
  MISSING_EVIDENCE: [
    "The fog is thick because the evidence file still has blank pages.",
    "This headstone needs facts before it gets a dramatic inscription.",
  ],
  HIGH_PRIORITY: [
    "The grave marker is glowing; the priority score puts this near the front of the patch queue.",
    "This one is rattling its chains at the scheduling board, based on the supplied risk factors.",
  ],
  ROUTINE: [
    "Quiet plot, tidy records, and no reason to wake the groundskeeper early.",
    "The local ghosts recommend routine monitoring and accurate paperwork.",
  ],
} as const;

type CommentaryContext = keyof typeof COMMENTARY;

function stableHash(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function selectContext(input: z.infer<typeof GhostCommentaryInputSchema>): CommentaryContext {
  if (input.officialState === "REMEDIATED") return "REMEDIATED";
  if (input.overdueTaskCount > 0) return "OVERDUE";
  if (input.missingEvidence.length > 0) return "MISSING_EVIDENCE";
  if (input.priority >= 70) return "HIGH_PRIORITY";
  return "ROUTINE";
}

function operationalSummary(
  input: z.infer<typeof GhostCommentaryInputSchema>,
  context: CommentaryContext,
): string {
  if (context === "REMEDIATED") {
    return `${input.vulnerabilityId} is marked REMEDIATED. Preserve its verification evidence.`;
  }
  if (context === "OVERDUE") {
    return `${input.overdueTaskCount} remediation task(s) are overdue by up to ${input.maxOverdueDays} day(s).`;
  }
  if (context === "MISSING_EVIDENCE") {
    const displayed = input.missingEvidence.slice(0, 4);
    const omittedCount = input.missingEvidence.length - displayed.length;
    const omitted = omittedCount > 0 ? `, plus ${omittedCount} more field(s)` : "";
    return `${input.vulnerabilityId} is missing: ${displayed.join(", ")}${omitted}.`;
  }
  return `${input.vulnerabilityId} has internal priority ${input.priority}/100 and official state ${input.officialState}.`;
}

/** Humor can be disabled without removing the operational message. */
export function createGhostCommentary(input: GhostCommentaryInput): GhostCommentaryResult {
  const value = GhostCommentaryInputSchema.parse(input);
  const context = selectContext(value);
  const choices = COMMENTARY[context];
  const selected = choices[stableHash(`${value.vulnerabilityId}:${context}`) % choices.length];

  return GhostCommentaryResultSchema.parse({
    enabled: value.enabled,
    context,
    commentary: value.enabled ? selected : null,
    operationalSummary: operationalSummary(value, context),
  });
}
