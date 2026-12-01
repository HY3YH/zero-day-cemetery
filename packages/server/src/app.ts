import { randomUUID, timingSafeEqual } from 'node:crypto';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyInstance } from 'fastify';
import { z, ZodError } from 'zod';
import { LocalAiProvider } from './ai/local-provider.js';
import { OpenAiProvider } from './ai/external-provider.js';
import { AiService } from './ai/service.js';
import { BoundedFetchClient } from './adapters/bounded-fetch.js';
import { CisaKevAdapter } from './adapters/cisa-kev.js';
import { EpssAdapter } from './adapters/epss.js';
import { NvdAdapter } from './adapters/nvd.js';
import { OsvAdapter } from './adapters/osv.js';
import { loadConfig, type ServerConfig } from './config.js';
import { openDatabase } from './db/database.js';
import { Repository } from './db/repository.js';
import { seedSyntheticData } from './db/seed-data.js';
import { registerAnalysisRoutes } from './routes/analysis-routes.js';
import { registerAssetRoutes } from './routes/asset-routes.js';
import { registerIntelligenceRoutes } from './routes/intelligence-routes.js';
import { registerOperationsRoutes } from './routes/operations-routes.js';
import { registerRemediationRoutes } from './routes/remediation-routes.js';
import { registerSystemRoutes } from './routes/system-routes.js';
import { registerVulnerabilityRoutes } from './routes/vulnerability-routes.js';
import { IntelligenceService } from './services/intelligence-service.js';
import { AppError } from './utils/errors.js';
import { scrubSecrets } from './utils/json.js';

export interface BuildAppOptions {
  config?: ServerConfig;
  repository?: Repository;
  now?: () => Date;
  createId?: () => string;
  fetchImplementation?: typeof fetch;
  seedOnEmpty?: boolean;
  logger?: boolean;
}

const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    correlationId: z.string(),
    details: z.unknown().optional(),
  }),
});

function tokenMatches(received: string | undefined, expected: string): boolean {
  if (!received?.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(received.slice(7), 'utf8');
  const configured = Buffer.from(expected, 'utf8');
  return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig();
  const now = options.now ?? (() => new Date());
  const repository = options.repository ?? new Repository(openDatabase(config.databasePath, now), {
    now,
    ...(options.createId ? { createId: options.createId } : {}),
  });
  const app = Fastify({
    bodyLimit: config.bodyLimitBytes,
    genReqId: () => options.createId?.() ?? randomUUID(),
    trustProxy: false,
    logger: options.logger === false || config.logLevel === 'silent'
      ? false
      : {
          level: config.logLevel,
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'req.headers.x-api-key',
              'request.headers.authorization',
              'request.headers.cookie',
              '*.apiKey',
              '*.token',
              '*.password',
              '*.secret',
            ],
            censor: '[REDACTED]',
          },
        },
  });

  await app.register(helmet, {
    global: true,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-origin' },
  });
  await app.register(cors, {
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['content-type', 'x-actor'],
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) callback(null, true);
      else callback(null, false);
    },
  });
  await app.register(rateLimit, {
    global: true,
    max: 240,
    timeWindow: '1 minute',
    ban: 3,
    allowList: [],
    keyGenerator: (request) => request.ip,
  });
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Zero-Day Cemetery API',
        description: 'Local-first defensive vulnerability intelligence and remediation API',
        version: '1.0.0',
      },
      servers: [{ url: `http://${config.host}:${config.port}` }],
      tags: [
        { name: 'system' },
        { name: 'vulnerabilities' },
        { name: 'assets' },
        { name: 'analysis' },
        { name: 'ai' },
        { name: 'remediations' },
        { name: 'intelligence' },
        { name: 'reports' },
        { name: 'settings' },
        { name: 'audit' },
      ],
    },
  });

  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-correlation-id', request.id);
    reply.header('cache-control', 'no-store');
    if (config.authToken && request.method !== 'OPTIONS') {
      if (!tokenMatches(request.headers.authorization, config.authToken)) {
        return reply.code(401).send(errorResponseSchema.parse({
          error: {
            code: 'UNAUTHORIZED',
            message: 'A valid bearer token is required for this API binding',
            correlationId: request.id,
          },
        }));
      }
      request.headers['x-actor'] = 'authenticated-api-client';
    }
  });
  app.addHook('onClose', async () => {
    repository.close();
  });

  if ((options.seedOnEmpty ?? config.seedDemoData ?? config.nodeEnv === 'development') && repository.countVulnerabilities() === 0) {
    seedSyntheticData(repository, now());
  }

  const boundedClient = new BoundedFetchClient({
    repository,
    timeoutMs: config.externalTimeoutMs,
    responseLimitBytes: config.externalResponseLimitBytes,
    ...(options.fetchImplementation ? { fetchImplementation: options.fetchImplementation } : {}),
    now,
  });
  const adapters = [new NvdAdapter(config.nvdApiKey), new CisaKevAdapter(), new EpssAdapter(), new OsvAdapter()];
  const intelligenceService = new IntelligenceService(repository, adapters, boundedClient, config, now);
  const localProvider = new LocalAiProvider(now);
  const externalProvider = config.aiProvider === 'openai' && config.aiApiKey
    ? new OpenAiProvider({
        apiKey: config.aiApiKey,
        model: config.aiModel,
        timeoutMs: config.externalTimeoutMs,
        responseLimitBytes: config.externalResponseLimitBytes,
        ...(options.fetchImplementation ? { fetchImplementation: options.fetchImplementation } : {}),
        now,
      })
    : undefined;
  const aiService = new AiService(repository, localProvider, externalProvider);

  await registerSystemRoutes(app, { repository, config, now });
  await registerVulnerabilityRoutes(app, repository, now);
  await registerAssetRoutes(app, repository);
  await registerAnalysisRoutes(app, repository, aiService);
  await registerRemediationRoutes(app, repository);
  await registerIntelligenceRoutes(app, intelligenceService);
  await registerOperationsRoutes(app, repository, config, now);

  app.get('/documentation', {
    schema: { hide: true },
  }, async (_request, reply) => {
    return reply.type('application/json; charset=utf-8').send(app.swagger());
  });

  app.setNotFoundHandler(async (request, reply) => {
    return reply.code(404).send(errorResponseSchema.parse({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested route was not found',
        correlationId: request.id,
      },
    }));
  });

  app.setErrorHandler(async (error, request, reply) => {
    const errorRecord = typeof error === 'object' && error !== null
      ? error as { code?: unknown; statusCode?: unknown }
      : {};
    const bodyTooLarge = errorRecord.code === 'FST_ERR_CTP_BODY_TOO_LARGE';
    const unsupportedMedia = errorRecord.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE';
    const rateLimited = errorRecord.statusCode === 429;
    const appError = error instanceof AppError ? error : null;
    const statusCode = bodyTooLarge ? 413 : unsupportedMedia ? 415 : rateLimited ? 429 : appError?.statusCode ?? 500;
    const code = bodyTooLarge
      ? 'PAYLOAD_TOO_LARGE'
      : unsupportedMedia
        ? 'UNSUPPORTED_MEDIA_TYPE'
        : rateLimited
          ? 'RATE_LIMITED'
          : appError?.code ?? 'INTERNAL_ERROR';
    const message = bodyTooLarge
      ? 'Request payload exceeds the configured size limit'
      : unsupportedMedia
        ? 'Only supported JSON content types are accepted'
        : rateLimited
          ? 'Too many requests'
          : appError?.message ?? 'An internal error occurred';
    const safeErrorName = error instanceof Error ? error.name.slice(0, 120) : 'UnknownError';
    if (statusCode >= 500) {
      request.log.error({ errorName: safeErrorName, errorCode: code, correlationId: request.id }, 'request failed');
    } else {
      request.log.info({ code, correlationId: request.id }, 'request rejected');
    }
    const details = appError?.details ?? (error instanceof ZodError
      ? error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
      : undefined);
    return reply.code(statusCode).send(errorResponseSchema.parse({
      error: {
        code,
        message,
        correlationId: request.id,
        ...(details === undefined ? {} : { details: scrubSecrets(details) }),
      },
    }));
  });

  return app;
}
