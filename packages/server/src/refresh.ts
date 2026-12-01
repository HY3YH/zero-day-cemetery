import { BoundedFetchClient } from './adapters/bounded-fetch.js';
import { CisaKevAdapter } from './adapters/cisa-kev.js';
import { EpssAdapter } from './adapters/epss.js';
import { NvdAdapter } from './adapters/nvd.js';
import { OsvAdapter } from './adapters/osv.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/database.js';
import { Repository } from './db/repository.js';
import { IntelligenceService } from './services/intelligence-service.js';

async function refresh(): Promise<void> {
  const config = loadConfig();
  const repository = new Repository(openDatabase(config.databasePath));
  try {
    const client = new BoundedFetchClient({
      repository,
      timeoutMs: config.externalTimeoutMs,
      responseLimitBytes: config.externalResponseLimitBytes,
    });
    const service = new IntelligenceService(
      repository,
      [new NvdAdapter(config.nvdApiKey), new CisaKevAdapter(), new EpssAdapter(), new OsvAdapter()],
      client,
      config,
    );
    const result = await service.refresh();
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } finally {
    repository.close();
  }
}

refresh().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Refresh failed';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
