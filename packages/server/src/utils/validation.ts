import type { ZodType } from 'zod';
import { ZodError } from 'zod';
import { ValidationError } from './errors.js';

export function parseInput<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(
      'Request validation failed',
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}

export function validateOutput<T>(schema: ZodType<T>, value: unknown): T {
  try {
    return schema.parse(value);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new Error(`Internal response validation failed: ${error.issues.map((issue) => issue.path.join('.')).join(', ')}`);
    }
    throw error;
  }
}
