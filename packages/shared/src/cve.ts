import { z } from "zod";

/** CVE identifiers use an uppercase prefix, a four-digit year, and 4–19 digits. */
export const CVE_ID_PATTERN = /^CVE-(\d{4})-(\d{4,19})$/;

export const CveIdSchema = z
  .string()
  .max(28)
  .superRefine((value, context) => {
    const match = CVE_ID_PATTERN.exec(value);
    if (!match) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Expected a CVE identifier in the form CVE-YYYY-NNNN (4–19 sequence digits)",
      });
      return;
    }

    const year = Number(match[1]);
    if (year < 1999) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "CVE year must be 1999 or later",
      });
    }
  });

export type CveId = z.infer<typeof CveIdSchema>;

export function isValidCveId(value: unknown): value is CveId {
  return CveIdSchema.safeParse(value).success;
}

/**
 * Normalization is explicit so validation never silently changes imported data.
 * Callers can normalize before parsing when their import policy permits it.
 */
export function normalizeCveId(value: string): string {
  return value.trim().toUpperCase();
}

export interface DuplicateCveId {
  readonly id: string;
  readonly indices: readonly number[];
}

/** Finds duplicates without mutating input. Matching is trim/case insensitive. */
export function findDuplicateCveIds(ids: readonly string[]): DuplicateCveId[] {
  const occurrences = new Map<string, number[]>();

  ids.forEach((id, index) => {
    const normalized = normalizeCveId(id);
    const indices = occurrences.get(normalized);
    if (indices) {
      indices.push(index);
    } else {
      occurrences.set(normalized, [index]);
    }
  });

  return [...occurrences.entries()]
    .filter(([, indices]) => indices.length > 1)
    .map(([id, indices]) => ({ id, indices: [...indices] }));
}

export type DuplicateResolution = "FIRST" | "LAST";

export interface DeduplicationResult<T> {
  readonly records: readonly T[];
  readonly duplicates: readonly DuplicateCveId[];
}

/** Deterministically keeps the first or last record for each normalized CVE ID. */
export function deduplicateByCveId<T extends { readonly id: string }>(
  records: readonly T[],
  resolution: DuplicateResolution = "FIRST",
): DeduplicationResult<T> {
  const duplicates = findDuplicateCveIds(records.map((record) => record.id));
  const selected = new Map<string, T>();

  for (const record of records) {
    const key = normalizeCveId(record.id);
    if (resolution === "LAST" || !selected.has(key)) {
      selected.set(key, record);
    }
  }

  return { records: [...selected.values()], duplicates };
}
