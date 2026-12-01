# @zdc/server

Fastify and SQLite backend for Zero-Day Cemetery. It is local-first: live intelligence feeds and external AI are disabled unless explicitly enabled.

## Commands

- `npm run dev --workspace @zdc/server` — start in watch mode
- `npm run build --workspace @zdc/server` — compile TypeScript
- `npm run seed --workspace @zdc/server` — initialize and idempotently seed synthetic local data
- `npm run refresh --workspace @zdc/server` — run one scheduled/manual intelligence refresh
- `npm run test --workspace @zdc/server` — run deterministic tests

The refresh command requires both `ENABLE_LIVE_FEEDS=true` and persisted setting `liveFeedsEnabled=true`. The API can change the latter through `PATCH /api/settings`. No adapter scans assets or executes vulnerability checks.

## Configuration

All secrets come from environment variables. Supported settings include `DATABASE_PATH`, `PORT`, `HOST`, `CORS_ORIGINS`, `ENABLE_LIVE_FEEDS`, `NVD_API_KEY`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `REQUEST_BODY_LIMIT_BYTES`, `EXTERNAL_TIMEOUT_MS`, and `EXTERNAL_RESPONSE_LIMIT_BYTES`.

`AI_PROVIDER=openai` is optional. Without it, the deterministic local provider remains fully functional.

## Shared integration boundary

`src/domain.ts` is the only file that imports `@zdc/shared`. It accepts common candidate export names for the pure scoring, simulation, state derivation, and transition functions, then validates their returned values. Compatibility implementations keep the server operable while package contracts are coordinated; remove those implementations once the shared barrel is finalized.
