# Tech Steering — Zero-Day Cemetery

## Stack
- Monorepo via npm workspaces: `packages/shared`, `packages/server`, `packages/web`.
- **shared**: TypeScript types + Zod schemas + pure domain logic (scoring,
  simulation, state machine). Zero runtime deps beyond zod. Reused by server & web.
- **server**: Node.js + Fastify + better-sqlite3 + Drizzle-style typed access
  (we use a thin typed repository layer over better-sqlite3 for reliability in
  an offline hackathon environment). Zod validation on every route.
- **web**: React + TypeScript + Vite + Tailwind CSS + Framer Motion + TanStack Query.

## Rules
- All domain math (risk scoring, simulation, state transitions) lives in
  `packages/shared` as PURE functions so it can be unit-tested deterministically
  and reused on client and server.
- Every API route validates input and output with Zod.
- Threat-intel adapters must support: rate limiting, retry with exponential
  backoff, local cache, provenance, last-updated timestamps, and offline fallback.
- No feature may require a paid cloud service to function locally.
- AI provider is abstracted behind an interface with a deterministic fallback.
- Prefer lightweight animation (Framer Motion + CSS). No heavy 3D engine.

## Testing
- Vitest for unit/integration (shared + server + web).
- Deterministic tests only — seed RNG, freeze clocks where time matters.
- Do not claim tests pass unless executed.

## Security defaults
- Treat all feed/import data as untrusted → validate + encode.
- Parameterized SQL only. Never string-concatenate SQL.
- Secrets from env only; never commit secrets; `.env` gitignored.
- Audit log for state-changing operations.
