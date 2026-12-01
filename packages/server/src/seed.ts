import { loadConfig } from './config.js';
import { openDatabase } from './db/database.js';
import { Repository } from './db/repository.js';
import { seedSyntheticData } from './db/seed-data.js';

const config = loadConfig();
const repository = new Repository(openDatabase(config.databasePath));

try {
  const result = seedSyntheticData(repository);
  process.stdout.write(`${JSON.stringify({ databasePath: config.databasePath, ...result })}\n`);
} finally {
  repository.close();
}
