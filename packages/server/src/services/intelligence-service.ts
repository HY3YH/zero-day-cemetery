import type { ServerConfig } from '../config.js';
import type { Repository, SourceHealth } from '../db/repository.js';
import type { ThreatAdapter, ThreatSource } from '../adapters/types.js';

export interface RefreshOutcome {
  source: ThreatSource;
  status: 'FRESH' | 'CACHED' | 'STALE' | 'ERROR' | 'DISABLED';
  recordsReceived: number;
  recordsMerged: number;
  retrievedAt: string | null;
  error: string | null;
}

export interface RefreshResponse {
  liveFeedsEnabled: boolean;
  outcomes: RefreshOutcome[];
}

function safeUpstreamMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'Source refresh failed';
  if (error.message.includes('validation') || error.name === 'ZodError') return 'Source response failed validation';
  if (error.message.includes('timed out')) return 'Source request timed out';
  if (error.message.includes('size limit')) return 'Source response exceeded the configured size limit';
  return 'Source refresh failed';
}

export class IntelligenceService {
  private readonly adaptersBySource: ReadonlyMap<ThreatSource, ThreatAdapter>;

  public constructor(
    private readonly repository: Repository,
    adapters: readonly ThreatAdapter[],
    private readonly client: Parameters<ThreatAdapter['fetch']>[1],
    private readonly config: Pick<ServerConfig, 'liveFeedsAllowed'>,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.adaptersBySource = new Map(adapters.map((adapter) => [adapter.source, adapter]));
  }

  public status(): { liveFeedsAllowed: boolean; liveFeedsEnabled: boolean; sources: SourceHealth[] } {
    const settings = this.repository.getSettings();
    return {
      liveFeedsAllowed: this.config.liveFeedsAllowed,
      liveFeedsEnabled: this.config.liveFeedsAllowed && settings.liveFeedsEnabled,
      sources: this.repository.listSourceHealth(),
    };
  }

  public async refresh(requestedSources?: readonly ThreatSource[]): Promise<RefreshResponse> {
    const enabled = this.config.liveFeedsAllowed && this.repository.getSettings().liveFeedsEnabled;
    const selectedSources = requestedSources?.length
      ? [...new Set(requestedSources)]
      : [...this.adaptersBySource.keys()];
    if (!enabled) {
      const outcomes = selectedSources.map<RefreshOutcome>((source) => {
        const previous = this.repository.listSourceHealth().find((entry) => entry.source === source);
        this.repository.setSourceHealth({
          source,
          status: 'DISABLED',
          lastAttemptAt: previous?.lastAttemptAt ?? null,
          lastSuccessAt: previous?.lastSuccessAt ?? null,
          recordCount: previous?.recordCount ?? 0,
          cachedUntil: previous?.cachedUntil ?? null,
          errorMessage: null,
        });
        return {
          source,
          status: 'DISABLED',
          recordsReceived: 0,
          recordsMerged: 0,
          retrievedAt: null,
          error: null,
        };
      });
      return { liveFeedsEnabled: false, outcomes };
    }

    const cveIds = this.repository.listVulnerabilityIds(100);
    const outcomes: RefreshOutcome[] = [];
    for (const source of selectedSources) {
      const adapter = this.adaptersBySource.get(source);
      if (!adapter) {
        outcomes.push({
          source,
          status: 'ERROR',
          recordsReceived: 0,
          recordsMerged: 0,
          retrievedAt: null,
          error: 'Source adapter is unavailable',
        });
        continue;
      }
      const attemptAt = this.now().toISOString();
      const previous = this.repository.listSourceHealth().find((entry) => entry.source === source);
      try {
        const result = await adapter.fetch({ cveIds, limit: 100 }, this.client);
        let merged = 0;
        for (const record of result.records) {
          const { id, ...patch } = record;
          this.repository.mergeVulnerability(id, patch, `intelligence:${source}`);
          merged += 1;
        }
        const status = result.mode === 'LIVE' ? 'FRESH' : result.mode === 'CACHE' ? 'CACHED' : 'STALE';
        this.repository.setSourceHealth({
          source,
          status,
          lastAttemptAt: attemptAt,
          lastSuccessAt: result.mode === 'STALE_CACHE' ? previous?.lastSuccessAt ?? null : attemptAt,
          recordCount: result.records.length,
          cachedUntil: result.expiresAt,
          errorMessage: null,
        });
        outcomes.push({
          source,
          status,
          recordsReceived: result.records.length,
          recordsMerged: merged,
          retrievedAt: result.retrievedAt,
          error: null,
        });
      } catch (error) {
        const message = safeUpstreamMessage(error);
        this.repository.setSourceHealth({
          source,
          status: 'ERROR',
          lastAttemptAt: attemptAt,
          lastSuccessAt: previous?.lastSuccessAt ?? null,
          recordCount: previous?.recordCount ?? 0,
          cachedUntil: previous?.cachedUntil ?? null,
          errorMessage: message,
        });
        outcomes.push({
          source,
          status: 'ERROR',
          recordsReceived: 0,
          recordsMerged: 0,
          retrievedAt: null,
          error: message,
        });
      }
    }
    this.repository.appendAudit('local-system', 'intelligence.refreshed', 'intelligence', 'sources', {
      outcomes: outcomes.map(({ source, status, recordsMerged }) => ({ source, status, recordsMerged })),
    });
    return { liveFeedsEnabled: true, outcomes };
  }
}
