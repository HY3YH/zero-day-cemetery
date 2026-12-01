import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { defaultWeights } from '../domain.js';
import { schemaSql } from './schema.js';

export type SqliteDatabase = Database.Database;

export function openDatabase(path: string, now: () => Date = () => new Date()): SqliteDatabase {
  if (path !== ':memory:' && !path.startsWith('file:')) mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const database = new Database(path);
  database.pragma('foreign_keys = ON');
  database.pragma('busy_timeout = 5000');
  if (path !== ':memory:') database.pragma('journal_mode = WAL');
  database.exec(schemaSql);
  database
    .prepare(`
      INSERT INTO settings (id, weights_json, reduced_motion, humor_enabled, live_feeds_enabled, updated_at)
      VALUES (1, ?, 0, 1, 0, ?)
      ON CONFLICT(id) DO NOTHING
    `)
    .run(JSON.stringify(defaultWeights), now().toISOString());
  for (const source of ['NVD', 'CISA_KEV', 'FIRST_EPSS', 'OSV']) {
    database
      .prepare(`
        INSERT INTO source_health (source, status, record_count)
        VALUES (?, 'NEVER', 0)
        ON CONFLICT(source) DO NOTHING
      `)
      .run(source);
  }
  return database;
}
