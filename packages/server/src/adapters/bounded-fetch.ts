import { createHash } from 'node:crypto';
import type { Repository } from '../db/repository.js';
import type { BoundedJsonClient, JsonRequest, JsonResponse, ThreatSource } from './types.js';

export interface BoundedFetchOptions {
  repository: Repository;
  timeoutMs: number;
  responseLimitBytes: number;
  fetchImplementation?: typeof fetch;
  now?: () => Date;
  sleep?: (milliseconds: number) => Promise<void>;
  maxAttempts?: number;
}

const allowedHosts = new Set([
  'services.nvd.nist.gov',
  'www.cisa.gov',
  'api.first.org',
  'api.osv.dev',
  'api.openai.com',
]);

const sourceIntervals: Readonly<Record<ThreatSource, number>> = {
  NVD: 650,
  CISA_KEV: 250,
  FIRST_EPSS: 250,
  OSV: 150,
};

class UpstreamError extends Error {
  public constructor(
    message: string,
    public readonly retryable: boolean,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export class BoundedFetchClient implements BoundedJsonClient {
  private readonly fetchImplementation: typeof fetch;
  private readonly now: () => Date;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly maxAttempts: number;
  private readonly nextRequestAt = new Map<ThreatSource, number>();
  private readonly requestChains = new Map<ThreatSource, Promise<void>>();

  public constructor(private readonly options: BoundedFetchOptions) {
    this.fetchImplementation = options.fetchImplementation ?? globalThis.fetch;
    this.now = options.now ?? (() => new Date());
    this.sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.maxAttempts = Math.max(1, Math.min(options.maxAttempts ?? 3, 4));
  }

  public async request(input: JsonRequest): Promise<JsonResponse> {
    this.assertUrl(input.url);
    const cachedCandidate = this.options.repository.getCache(input.cacheKey);
    const currentTime = this.now().getTime();
    const cachedDigestMatches = cachedCandidate
      ? createHash('sha256').update(JSON.stringify(cachedCandidate.payload)).digest('hex') === cachedCandidate.sha256
      : false;
    const cachedAgeMs = cachedCandidate ? currentTime - Date.parse(cachedCandidate.retrievedAt) : Number.POSITIVE_INFINITY;
    const cached = cachedCandidate && cachedDigestMatches && cachedAgeMs >= 0 && cachedAgeMs <= 7 * 24 * 60 * 60 * 1_000
      ? cachedCandidate
      : null;
    if (cached && Date.parse(cached.expiresAt) > currentTime) {
      return {
        payload: cached.payload,
        mode: 'CACHE',
        retrievedAt: cached.retrievedAt,
        expiresAt: cached.expiresAt,
      };
    }

    try {
      const payload = await this.withRetries(input);
      const retrievedAt = this.now().toISOString();
      const expiresAt = new Date(this.now().getTime() + input.ttlMs).toISOString();
      const serialized = JSON.stringify(payload);
      this.options.repository.putCache({
        cacheKey: input.cacheKey,
        source: input.source,
        payload,
        sha256: createHash('sha256').update(serialized).digest('hex'),
        retrievedAt,
        expiresAt,
      });
      return { payload, mode: 'LIVE', retrievedAt, expiresAt };
    } catch (error) {
      if (cached) {
        return {
          payload: cached.payload,
          mode: 'STALE_CACHE',
          retrievedAt: cached.retrievedAt,
          expiresAt: cached.expiresAt,
        };
      }
      throw error;
    }
  }

  private assertUrl(url: URL): void {
    if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname) || url.username || url.password) {
      throw new Error('External URL is not on the HTTPS source allowlist');
    }
  }

  private async withRetries(input: JsonRequest): Promise<unknown> {
    let lastError: unknown;
    for (let attempt = 0; attempt < this.maxAttempts; attempt += 1) {
      try {
        await this.schedule(input.source);
        return await this.fetchOnce(input);
      } catch (error) {
        lastError = error;
        const retryable = error instanceof UpstreamError && error.retryable;
        if (!retryable || attempt === this.maxAttempts - 1) break;
        const exponentialDelay = Math.min(2_000, 200 * 2 ** attempt);
        await this.sleep(Math.min(2_000, error.retryAfterMs ?? exponentialDelay));
      }
    }
    throw lastError instanceof Error ? lastError : new Error('External source request failed');
  }

  private async schedule(source: ThreatSource): Promise<void> {
    const previous = this.requestChains.get(source) ?? Promise.resolve();
    let release: (() => void) | undefined;
    const current = new Promise<void>((resolve) => { release = resolve; });
    this.requestChains.set(source, previous.then(() => current));
    await previous;
    try {
      const currentTime = this.now().getTime();
      const wait = Math.max(0, (this.nextRequestAt.get(source) ?? 0) - currentTime);
      if (wait > 0) await this.sleep(wait);
      this.nextRequestAt.set(source, this.now().getTime() + sourceIntervals[source]);
    } finally {
      release?.();
    }
  }

  private async fetchOnce(input: JsonRequest): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await this.fetchImplementation(input.url, {
        method: input.method ?? 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          accept: 'application/json',
          'user-agent': 'zero-day-cemetery/1.0 defensive-intelligence-client',
          ...(input.body === undefined ? {} : { 'content-type': 'application/json' }),
          ...input.headers,
        },
        ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
      });
      const retryAfter = response.headers.get('retry-after');
      if (!response.ok) {
        throw new UpstreamError(
          `Source returned HTTP ${response.status}`,
          response.status === 408 || response.status === 429 || response.status >= 500,
          retryAfter && /^\d+$/u.test(retryAfter) ? Number(retryAfter) * 1_000 : undefined,
        );
      }
      const contentLength = response.headers.get('content-length');
      if (contentLength && Number(contentLength) > this.options.responseLimitBytes) {
        throw new UpstreamError('Source response exceeded the configured size limit', false);
      }
      const bytes = await this.readBoundedBody(response);
      try {
        return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
      } catch {
        throw new UpstreamError('Source returned invalid UTF-8 JSON', false);
      }
    } catch (error) {
      if (error instanceof UpstreamError) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new UpstreamError('Source request timed out', true);
      }
      throw new UpstreamError('Source request failed', true);
    } finally {
      clearTimeout(timer);
    }
  }

  private async readBoundedBody(response: Response): Promise<Uint8Array> {
    if (!response.body) return new Uint8Array();
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      total += item.value.byteLength;
      if (total > this.options.responseLimitBytes) {
        await reader.cancel();
        throw new UpstreamError('Source response exceeded the configured size limit', false);
      }
      chunks.push(item.value);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }
}
