export function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

const secretKeyPattern = /(?:api[-_]?key|authorization|cookie|password|secret|token)/iu;

export function scrubSecrets(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[TRUNCATED]';
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => scrubSecrets(item, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .slice(0, 100)
        .map(([key, item]) => [key, secretKeyPattern.test(key) ? '[REDACTED]' : scrubSecrets(item, depth + 1)]),
    );
  }
  if (typeof value === 'string') return value.slice(0, 8_000);
  return value;
}

export function safeJson(value: unknown): string {
  return JSON.stringify(scrubSecrets(value));
}
