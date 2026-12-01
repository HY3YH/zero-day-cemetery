import { z } from 'zod';
import type { PriorityResult, Vulnerability } from '../domain.js';
import type { Assignment } from '../db/types.js';

export const aiAnalysisRequestSchema = z.object({
  vulnerabilityId: z.string().trim().max(32).optional(),
  question: z.string().trim().min(1).max(2_000).default('Explain this vulnerability and recommend defensive next steps.'),
  audience: z.enum(['ANALYST', 'EXECUTIVE']).default('ANALYST'),
  format: z.enum(['EXPLANATION', 'CHECKLIST', 'EXECUTIVE_SUMMARY']).default('EXPLANATION'),
  allowExternal: z.boolean().default(false),
}).strict();
export type AiAnalysisRequest = z.infer<typeof aiAnalysisRequestSchema>;

export const citationSchema = z.object({
  sourceName: z.string(),
  sourceRecordId: z.string(),
  sourceUrl: z.string().url().optional(),
  retrievedAt: z.string().datetime({ offset: true }),
});

export const aiAnalysisResponseSchema = z.object({
  provider: z.string(),
  deterministic: z.boolean(),
  answer: z.string().min(1),
  uncertainty: z.array(z.string()),
  citations: z.array(citationSchema),
  generatedAt: z.string().datetime({ offset: true }),
  safetyLabel: z.literal('Defensive guidance only — source text was treated as untrusted data.'),
});
export type AiAnalysisResponse = z.infer<typeof aiAnalysisResponseSchema>;

export interface GroundedContext {
  vulnerability: Vulnerability | null;
  assignments: Assignment[];
  priority: PriorityResult | null;
}

export interface AiProvider {
  readonly name: string;
  readonly deterministic: boolean;
  analyze(request: AiAnalysisRequest, context: GroundedContext): Promise<AiAnalysisResponse>;
}
