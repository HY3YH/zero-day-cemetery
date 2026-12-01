import { resolve } from 'node:path';
import { z } from 'zod';

const booleanFromEnvironment = z
  .enum(['true', 'false', '1', '0'])
  .default('false')
  .transform((value) => value === 'true' || value === '1');

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8787),
  DATABASE_PATH: z.string().trim().optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  ENABLE_LIVE_FEEDS: booleanFromEnvironment,
  SEED_DEMO_DATA: booleanFromEnvironment,
  NVD_API_KEY: z.string().optional(),
  ZDC_API_TOKEN: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().min(32).max(256).optional(),
  ),
  AI_PROVIDER: z.enum(['none', 'local', 'openai']).default('none'),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().trim().min(1).default('gpt-4o-mini'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  REQUEST_BODY_LIMIT_BYTES: z.coerce.number().int().min(16_384).max(5_000_000).default(1_048_576),
  EXTERNAL_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(8_000),
  EXTERNAL_RESPONSE_LIMIT_BYTES: z.coerce.number().int().min(16_384).max(10_000_000).default(2_000_000),
});

export interface ServerConfig {
  nodeEnv: 'development' | 'test' | 'production';
  host: string;
  port: number;
  databasePath: string;
  corsOrigins: readonly string[];
  liveFeedsAllowed: boolean;
  seedDemoData?: boolean;
  nvdApiKey?: string;
  authToken?: string;
  aiProvider: 'none' | 'local' | 'openai';
  aiApiKey?: string;
  aiModel: string;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  bodyLimitBytes: number;
  externalTimeoutMs: number;
  externalResponseLimitBytes: number;
}

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = environmentSchema.parse(environment);
  const corsOrigins = parsed.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .filter((origin) => {
      try {
        const url = new URL(origin);
        return url.protocol === 'http:' || url.protocol === 'https:';
      } catch {
        return false;
      }
    });

  const loopbackHosts = new Set(['127.0.0.1', '::1', 'localhost']);
  if (!loopbackHosts.has(parsed.HOST) && !parsed.ZDC_API_TOKEN) {
    throw new Error('Remote binding requires ZDC_API_TOKEN with at least 32 characters');
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    host: parsed.HOST,
    port: parsed.PORT,
    databasePath: parsed.DATABASE_PATH ?? resolve(process.cwd(), 'data', 'zero-day-cemetery.sqlite'),
    corsOrigins,
    liveFeedsAllowed: parsed.ENABLE_LIVE_FEEDS,
    seedDemoData: parsed.SEED_DEMO_DATA || parsed.NODE_ENV === 'development',
    ...(parsed.NVD_API_KEY ? { nvdApiKey: parsed.NVD_API_KEY } : {}),
    ...(parsed.ZDC_API_TOKEN ? { authToken: parsed.ZDC_API_TOKEN } : {}),
    aiProvider: parsed.AI_PROVIDER,
    ...(parsed.AI_API_KEY ? { aiApiKey: parsed.AI_API_KEY } : {}),
    aiModel: parsed.AI_MODEL,
    logLevel: parsed.LOG_LEVEL,
    bodyLimitBytes: parsed.REQUEST_BODY_LIMIT_BYTES,
    externalTimeoutMs: parsed.EXTERNAL_TIMEOUT_MS,
    externalResponseLimitBytes: parsed.EXTERNAL_RESPONSE_LIMIT_BYTES,
  };
}
