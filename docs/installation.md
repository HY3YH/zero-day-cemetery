# Installation and Operations

This guide describes Zero-Day Cemetery as built on 2026-12-01 (JST). The default setup runs offline with labeled synthetic data and needs no API keys. Steps that were not run in this project say so.

## Prerequisites

| Requirement | Details |
|---|---|
| Node.js | 22.12 or later. Only v24.21.0 was exercised. The dependencies set the floor: better-sqlite3 13 needs Node 22+, Vite 8 needs 20.19+ or 22.12+, and Vitest 5 (tests) needs 22.12+, 24.x, or 26+. The `engines` fields in the root, shared, and server `package.json` files say `>=22.12.0`. |
| npm | Any npm with workspaces and lockfile v3 support. Verified with 11.19.0. |
| Native module | better-sqlite3 13. Its npm package includes prebuilt binaries for macOS, Linux (glibc and musl), and Windows on x64 and arm64, so those platforms need no compiler. Other platforms need a source build with node-gyp, which was not tried. |
| Shell | A POSIX shell (macOS or Linux) for `npm run dev` and the `export` examples below. |
| Browser | A current browser with JavaScript enabled. |
| Network | Needed for `npm install`. At runtime only for opt-in live feeds or external AI. |
| Verified platform | macOS (darwin, arm64), Node.js v24.21.0, npm 11.19.0. Linux and Windows were not tested. |

## Install

```bash
git clone https://github.com/HY3YH/zero-day-cemetery.git
cd zero-day-cemetery
npm install
```

- Run as a normal user, not root, and install nothing globally.
- `npm ci` installs exactly what the committed `package-lock.json` pins. It was not re-run from a fresh clone in this cycle.
- **No separate build step for development.** The API imports `@zdc/shared` from its compiled output, `packages/shared/dist`, and `dist/` is not committed. The root scripts `npm run dev`, `npm run dev:server`, and `npm run seed` build it first (`predev`, `predev:server`, and `preseed`), so a fresh clone needs only `npm install` and then `npm run dev`. After you change `packages/shared/src`, restart `npm run dev` so that its `predev` step rebuilds the shared package.
- **`npm start` and `npm run refresh` build nothing.** On a fresh clone, run `npm run build` before `npm start --workspace @zdc/server` (it runs the compiled server) or `npm run refresh --workspace @zdc/server` (for this one, `npm run build:shared` is enough).
- `npm test` does not depend on the shared build: the server tests alias `@zdc/shared` to its source, and the web app does not import the shared package.
- The root `package.json` has an `allowScripts` list for npm's install-script policy (see npm's [approve-scripts documentation](https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts/)). It allows `better-sqlite3@13.0.3` and `esbuild@0.28.2` and denies `fsevents`.

## Run modes

### Connected development (default)

```bash
npm run dev
```

- The API runs with `tsx watch` on `http://127.0.0.1:8787` and restarts when server files change.
- The web app runs on Vite at <http://localhost:5173> and proxies `/api` to `http://localhost:8787`, or to `ZDC_API_PROXY` if set.
- On first start the API seeds an empty database (see [Demo data and reset](#demo-data-and-reset)). The sidebar then shows LOCAL SYNTHETIC DATA and the banner reads "Local synthetic demonstration data is active".
- `curl -s http://127.0.0.1:8787/api/health` should report `"mode":"OFFLINE"` and `"syntheticRecords":500` on a fresh seed.
- `GET /documentation` returns the OpenAPI JSON (paths, tags, and summaries; no request or response body schemas). There is no Swagger UI.
- The root `dev` script joins the two servers with `&`, so it needs a POSIX shell. On Windows see [Troubleshooting](#troubleshooting).

### Browser-only demo

```bash
npm run dev:web
```

Without the API, the sidebar shows BROWSER DEMO MODE and the banner reads "Synthetic demonstration data is active". The app serves 48 browser-generated synthetic records (CVE-2099-12000 to CVE-2099-12047). Remediation transitions and task creation run in a browser sandbox with the server's rules; the notice "Browser sandbox" says the changes stay in the tab and reset on reload. The simulator and AI Gravedigger use browser models. The Vite terminal may log `http proxy error` lines for `/api`; that is expected in this mode.

### Production build

```bash
npm run build                          # shared (tsc), server (tsc), web (tsc --noEmit, vite build)
npm start --workspace @zdc/server      # node dist/index.js on http://127.0.0.1:8787
npm run preview --workspace @zdc/web   # serves packages/web/dist on http://localhost:4173
```

- Output: `packages/server/dist` and `packages/web/dist`. Fastify serves only the API, not the web bundle.
- `npm start` does not set `NODE_ENV`, so it defaults to `development` and seeds an empty database with synthetic data. For real data, follow [Live threat feeds](#live-threat-feeds).
- **Proxy caveat:** the `/api` proxy is defined under `server.proxy` in `packages/web/vite.config.ts`. Vite documents that `preview.proxy` defaults to `server.proxy` ([Vite preview options](https://vite.dev/config/preview-options)), so preview should forward `/api` as well. This was not verified here. If preview shows BROWSER DEMO MODE while the API runs, use `npm run dev:web` against the built API, or serve `packages/web/dist` behind a reverse proxy that routes `/api` to the API.

### Static hosting (GitHub Pages)

```bash
VITE_STATIC_DEMO=true npm run build --workspace @zdc/web -- --base=/<repo-name>/
```

- The output in `packages/web/dist` runs alone in the browser. The sidebar shows STATIC BROWSER DEMO and the banner reads "Hosted demo: synthetic data only". It makes no API, feed, or AI requests. Routes are hash-based (`#/cemetery`, `#/simulator`, and so on), so the host needs no rewrite rules.
- `--base` must match the URL path: `/<repo-name>/` for a project site at `https://<user>.github.io/<repo-name>/`. Omit it for a site served from the domain root.
- To publish, commit the contents of `packages/web/dist` (not the folder itself) to the root of a `gh-pages` branch and push it. In the repository settings under Pages, deploy from the `gh-pages` branch, root folder.
- The live demo at <https://hy3yh.github.io/zero-day-cemetery/> was built with `--base=/zero-day-cemetery/` and is served from the `gh-pages` branch.

## Demo data and reset

- **Automatic seed:** when the database holds no vulnerabilities and `NODE_ENV` is `development` (the default) or `SEED_DEMO_DATA=true`, the API seeds 500 synthetic vulnerabilities (CVE-2099-10001 to CVE-2099-10500), 50 synthetic assets ("Synthetic asset 001" to "050", owners `team-N@example.invalid`), 500 assignments, 20 remediation tasks (OPEN or IN_PROGRESS), and about 1,070 audit events with actor `synthetic-seed`.
- Every seeded record carries provenance `synthetic-seed`. Seeded KEV flags are synthetic scenario flags, not real CISA KEV membership, and the UI shows them as "Synthetic KEV scenario".
- **`npm run seed`** seeds the configured database whatever `NODE_ENV` is. It does not duplicate records, but each run appends about 500 more audit events.
- **Reset:** stop the server, delete `packages/server/data/zero-day-cemetery.sqlite*` (or the files at your `DATABASE_PATH`), and start the server again. This permanently deletes every local task, setting, and audit event in that database.
- **Browser state:** the sandbox resets on reload. Settings are kept in the browser's localStorage under `zdc.settings.v1`; clear the site data to reset them.

## Configuration

The server reads environment variables once at startup (`packages/server/src/config.ts`). It does **not** load `.env` files. To use the template:

```bash
cp .env.example .env
# edit .env, then export it into the shell that starts the app
set -a; source .env; set +a
npm run dev
```

`set -a` exports every variable that `source` defines, for that shell session only. For a single run you can also prefix the command, for example `PORT=8788 npm run dev:server`. Keep comments on their own lines, and comment out optional values instead of leaving them empty unless the table says empty is allowed. Invalid values stop startup with a validation error that names the variable.

### Server variables

| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production`. `development` seeds an empty database with synthetic data. |
| `HOST` | `127.0.0.1` | Any value other than `127.0.0.1`, `::1`, or `localhost` requires `ZDC_API_TOKEN`, or startup fails. |
| `PORT` | `8787` | 1–65535. If you change it, point the web dev server at it with `ZDC_API_PROXY`. |
| `DATABASE_PATH` | `<cwd>/data/zero-day-cemetery.sqlite` | The npm scripts run in `packages/server`, so the default is `packages/server/data/zero-day-cemetery.sqlite`, and relative paths resolve from there. Do not set it to an empty value: that opens a temporary in-memory database that is lost on exit. |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated exact origins (`http` or `https`). Invalid entries are dropped. Requests through the Vite proxy are same-origin and do not depend on it. |
| `ENABLE_LIVE_FEEDS` | `false` | `true`, `false`, `1`, or `0`. Environment gate for NVD, CISA KEV, FIRST EPSS, and OSV. A refresh also needs the in-app setting. |
| `SEED_DEMO_DATA` | `false` | `true`, `false`, `1`, or `0`. Seeds an empty database outside `development`. |
| `NVD_API_KEY` | unset | Optional; empty is allowed. Sent only to the NVD API, in the `apiKey` header. |
| `ZDC_API_TOKEN` | unset | 32–256 characters; empty means unset. When set, every route requires `Authorization: Bearer <token>`. API-only, see [Remote binding](#remote-binding-and-api-token). |
| `AI_PROVIDER` | `none` | `none`, `local`, or `openai`. `none` and `local` both use the deterministic local provider. Anthropic is not implemented. |
| `AI_API_KEY` | unset | Optional; empty is allowed. OpenAI key, used only with `AI_PROVIDER=openai` and a request that sets `allowExternal: true`. |
| `AI_MODEL` | `gpt-4o-mini` | Must not be empty. |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, or `silent`. Logs redact authorization, cookie, API key, token, password, and secret fields. |
| `REQUEST_BODY_LIMIT_BYTES` | `1048576` | 16,384–5,000,000. Larger bodies get 413 `PAYLOAD_TOO_LARGE`. |
| `EXTERNAL_TIMEOUT_MS` | `8000` | 500–30,000. Timeout per attempt for feed and OpenAI requests. |
| `EXTERNAL_RESPONSE_LIMIT_BYTES` | `2000000` | 16,384–10,000,000. Cap on each upstream response. |

### Web variables

These are read by Vite, not by the server. `VITE_` values are embedded in the bundle at build time, so never put a secret in them.

| Variable | Default | Notes |
|---|---|---|
| `ZDC_API_PROXY` | `http://localhost:8787` | Target of the `/api` proxy in the Vite dev server. |
| `VITE_STATIC_DEMO` | unset | `true` at build time produces the browser-only static demo. |
| `VITE_API_BASE_URL` | unset (same origin) | Build-time prefix for API requests. If it names another origin, add the web origin to `CORS_ORIGINS`. Not verified. |

## Live threat feeds

Live requests to NVD, CISA KEV, FIRST EPSS, and OSV have **not** been run in this project. The adapters are tested against fixtures only.

**Two gates.** A refresh contacts a source only when both are on:

1. `ENABLE_LIVE_FEEDS=true` in the server environment at startup.
2. The in-app setting "Enable live threat feeds" (Settings page), stored in the database. The UI saves it to the API when connected; you can also send `PATCH /api/settings` with `{"liveFeedsEnabled": true}`.

`GET /api/health` reports `"mode":"LIVE_FEEDS_ENABLED"` only when both are on. Otherwise a refresh makes no network call and every source reports `DISABLED`.

**Use a separate database for real data.** Do not enable feeds on the demo database. The CISA KEV adapter merges the whole real KEV catalog into whichever database is open, which would mix real records and provenance with synthetic ones. The synthetic 2099 IDs also match no real record, so NVD, EPSS, and OSV lookups for them return nothing useful.

```bash
export NODE_ENV=production SEED_DEMO_DATA=false ENABLE_LIVE_FEEDS=true
export DATABASE_PATH="$HOME/zdc-data/zero-day-cemetery-live.sqlite"   # outside the repository
# export NVD_API_KEY=<your key>                                        # optional
npm run build
npm start --workspace @zdc/server
npm run dev:web    # in a second terminal, for the UI
```

The database starts empty, so the cemetery has no graves until a refresh. Turn on "Enable live threat feeds" in Settings. The browser remembers that toggle, but each database keeps its own copy, so if it is already on from an earlier session, switch it off and on again (or send the `PATCH` above). If the environment gate is closed, Settings shows "Live feeds remain blocked". Then refresh in one of three ways:

- **UI:** Threat Intelligence → "Refresh sources" (enabled once the in-app setting is on). It requests all four sources.
- **API:** rate-limited to 4 requests per 10 minutes. `sources` is optional and accepts any of `NVD`, `CISA_KEV`, `FIRST_EPSS`, `OSV`.

  ```bash
  curl -s -X POST http://127.0.0.1:8787/api/intelligence/refresh \
    -H 'content-type: application/json' -d '{"sources":["CISA_KEV","FIRST_EPSS"]}'
  ```

- **CLI:** `npm run refresh --workspace @zdc/server`, run with the same environment (same `DATABASE_PATH`, `ENABLE_LIVE_FEEDS=true`). It refreshes all four sources, takes no arguments, and prints the outcomes as JSON. A failing source appears as `ERROR` in that output; the exit code is 1 only when the refresh itself fails, for example on invalid configuration.

What a refresh fetches: the full CISA KEV catalog, EPSS scores for up to 100 CVE IDs already in the database, and NVD and OSV records for up to 25 of them. The ID list is read when the refresh starts, so on an empty database the first refresh brings in the KEV catalog and one NVD page of up to 100 records, and EPSS and OSV data arrive with the next refresh. Responses are cached in the `source_cache` table (NVD and KEV 6 h, EPSS 24 h, OSV 12 h). When a request fails, a cached copy up to 7 days old is used and the source shows `STALE`. Only the CISA KEV adapter sets KEV membership or confirmed evidence.

**No overlap lock.** Nothing stops two refreshes from running at once, for example the UI button during a scheduled CLI run. If you schedule the CLI, make sure runs never overlap (on Linux, `flock -n` works) and space them wider than one run.

See [Data sources](data-sources.md) for source semantics and terms of use.

## Optional external AI

- Only OpenAI is implemented (Chat Completions on `api.openai.com`, temperature 0). It was never called in this project.
- It needs all three: `AI_PROVIDER=openai`, `AI_API_KEY`, and `allowExternal: true` on the `POST /api/ai/analyze` request. Otherwise the `deterministic-local` provider answers.
- **The web UI never sends `allowExternal`**, so the AI Gravedigger page always uses the local provider. External AI is reachable through the API only.
- OpenAI receives a pseudonymized prompt: assets become `asset-N`; asset names, owners, notes, and descriptions are left out; `<` and `>` are escaped; instruction markers are stripped. Requests to automate attacks are refused locally and never sent. Any external failure falls back to the local provider. The `provider` field of the response names the provider that answered.

```bash
# CVE-2099-10131 is a synthetic demo record from the seeded database.
curl -s -X POST http://127.0.0.1:8787/api/ai/analyze -H 'content-type: application/json' \
  -d '{"vulnerabilityId":"CVE-2099-10131","audience":"ANALYST","format":"EXPLANATION","allowExternal":true}'
```

## Remote binding and API token

- The API binds to `127.0.0.1` by default. Any other `HOST`, such as `0.0.0.0`, requires `ZDC_API_TOKEN`; otherwise startup fails with "Remote binding requires ZDC_API_TOKEN with at least 32 characters".
- With a token, every route except CORS preflight requires `Authorization: Bearer <token>` and answers 401 `UNAUTHORIZED` otherwise. The audit actor becomes `authenticated-api-client`.
- **Token mode is API-only.** The bundled UI never sends the token, and CORS does not allow the `Authorization` header, so the UI falls back to browser demo data.
- The API speaks plain HTTP. Put a TLS-terminating reverse proxy in front of it before any network use. The global rate limit is 240 requests per minute per client IP, and the server does not trust proxy headers, so behind a proxy every client counts as the proxy's IP.

```bash
export ZDC_API_TOKEN="$(openssl rand -hex 32)"
HOST=0.0.0.0 NODE_ENV=production npm start --workspace @zdc/server
curl -s -H "Authorization: Bearer $ZDC_API_TOKEN" http://127.0.0.1:8787/api/health
```

Read [Security limitations](security-limitations.md) before exposing the API beyond your machine.

## Data storage and backup

- **Database:** one SQLite file at `DATABASE_PATH` (default `packages/server/data/zero-day-cemetery.sqlite`) in WAL mode, so `-wal` and `-shm` files sit beside it while the server runs. A missing directory is created with mode 0700. Git ignores `*.sqlite`, `*.sqlite-wal`, and `*.sqlite-shm`.
- **Contents:** vulnerabilities, assets, assignments, remediation tasks, audit events, settings, source health, and the feed cache (`source_cache`). The cache can be rebuilt from the sources; tasks, assets, settings, and audit history cannot.
- **Backup:** stop the server and any refresh, then copy the `.sqlite` file together with any `-wal` and `-shm` files. Restore the same way while stopped.
- **No migrations:** tables are created with `CREATE TABLE IF NOT EXISTS`, and the `schema_migrations` table is unused. Back up before upgrading; a later schema change would not be applied to an existing database.
- **Audit trail:** append-only through the API (there are no update or delete routes), but not protected inside the database. Anyone with file access can change it. The audit actor comes from the unauthenticated `x-actor` header (default `local-user`).

## Verification commands

```bash
node --version                        # 22.12 or later; verified v24.21.0
npm test                              # shared (type check + Vitest), server, web
npm run build                         # shared → server → web, including type checks
npm audit                             # 0 known vulnerabilities on 2026-12-01
node scripts/secret-guard.mjs --all   # scans the files Git would publish (needs git)
```

- One package at a time: `npm run test --workspace @zdc/shared`, `npm run test --workspace @zdc/server`, or `npm run test --workspace @zdc/web` (also `npm run test:server` and `npm run test:web` at the root).
- The secret guard prints `file:line` and a rule name for credentials, private keys, published `.env` files, or absolute home-directory paths, never the matched value. It exits 0 when clean and 2 when it finds something.
- `npm run lint` is a placeholder that only prints a message. Type checks run in `npm run build` and in the shared test script.
- `npm run test:e2e --workspace @zdc/web` runs two Playwright smoke tests from `packages/web/e2e`. They were **not run** in this cycle. They start their own Vite dev server on port 4173, expect the API to be down (they assert the browser demo banner and 48 graves), and need Playwright's browsers (`npx playwright install chromium`).
- With the API running: `curl -s http://127.0.0.1:8787/api/health` and `curl -s http://127.0.0.1:8787/api/intelligence/status`.

Results of the last verified run are in the [Testing report](testing-report.md).

## Troubleshooting

**The API stops with a module-not-found error that mentions `@zdc/shared` or `packages/shared/dist`.** The compiled shared package is missing. The root `npm run dev`, `npm run dev:server`, and `npm run seed` build it first, but `npm start --workspace @zdc/server`, `npm run refresh --workspace @zdc/server`, and scripts started directly in a workspace (for example `npm run dev --workspace @zdc/server`) do not. Run `npm run build` (or `npm run build:shared`) and start again. Until then the UI shows BROWSER DEMO MODE.

**Port already in use (`EADDRINUSE`).** An earlier API process may still be running. Find it with `lsof -nP -iTCP:8787 -sTCP:LISTEN` and stop it, or move the API with `PORT=8788` and start the web dev server with `ZDC_API_PROXY=http://localhost:8788`. If port 5173 is taken, Vite picks the next free port and prints it; open that address.

**better-sqlite3 fails to load.** Check `node --version` first: better-sqlite3 13 needs Node 22 or later. After switching Node versions, delete `node_modules` and run `npm install` again. On a platform without a bundled binary (anything other than x64 or arm64 on macOS, Linux, or Windows), it has to be built from source with node-gyp, which needs Python 3 and a C++ toolchain. That path was not tried.

**`npm run dev` on Windows.** cmd.exe runs commands joined by `&` one after the other, so the web app never starts while the API runs. Use two terminals with `npm run dev:server` and `npm run dev:web`. Set variables with `$env:NAME="value"` in PowerShell instead of the `NAME=value command` form. Windows was not tested.

**`.env` changes have no effect.** The server does not read `.env`. Export it in the shell that starts the app (`set -a; source .env; set +a`), then stop and restart `npm run dev` from that shell. `env | grep -E '^(NODE_ENV|HOST|PORT|DATABASE_PATH|ENABLE_LIVE_FEEDS|AI_)'` shows what the process will see.

**Startup fails with an error naming `AI_MODEL`.** `AI_MODEL=` is empty. Set a model name or delete the line to use `gpt-4o-mini`. Empty or invalid `HOST`, `PORT`, `LOG_LEVEL`, or boolean values (only `true`, `false`, `1`, `0`) fail the same way, as does a `ZDC_API_TOKEN` shorter than 32 characters.

**"Remote binding requires ZDC_API_TOKEN with at least 32 characters".** `HOST` is not `127.0.0.1`, `::1`, or `localhost`. Use `HOST=127.0.0.1`, or set a token and accept that the UI cannot connect in token mode.

**The UI shows BROWSER DEMO MODE although the API runs.** The UI checks `/api/health` through the proxy with a 2-second timeout and falls back on any failure. Check that:

- the API has finished starting (the first start seeds 500 records before it listens), then reload the page;
- `curl -s http://127.0.0.1:8787/api/health` answers, and `ZDC_API_PROXY` matches a changed `PORT`;
- `ZDC_API_TOKEN` is not set, because the UI cannot send it;
- you opened the Vite dev server (or a preview whose proxy works), not a `VITE_STATIC_DEMO=true` build, which shows STATIC BROWSER DEMO.

**Data disappears after a restart.** `DATABASE_PATH` is probably set to an empty value, which opens a temporary in-memory database. Unset it or give it a file path.

**413 `REPORT_TOO_LARGE` from `GET /api/reports/:format`.** Server exports stop at 2,000 rows. A fresh seed has about 1,070 audit events and each `npm run seed` adds about 500, so the default `section=audit` export passes the cap after two re-seeds (each export also adds a `report.exported` event). Export another section such as `?section=vulnerabilities`, reset the demo database, or use the Reports page exports, which run in the browser over the audit events the page loaded (the 200 most recent).

**409 `CONFLICT` when editing only notes, owner, or due date.** `PATCH /api/remediations` treats a request without a new status as a same-status transition, which the state machine rejects. This is a known gap. Send the edit together with a valid status change, for example IN_PROGRESS → VERIFYING with `{"id":"<task id>","status":"VERIFYING","notes":"..."}`. A 409 also means an invalid transition such as FAILED → VERIFIED, and a 400 `VALIDATION_ERROR` ("New verification evidence is required for VERIFIED and FAILED statuses") means VERIFIED or FAILED was sent without new `verificationEvidence`: either none, or the same text as the evidence already stored on the task.

**500 `INTERNAL_ERROR` for a malformed request body.** Some framework-level client errors, such as invalid JSON, are reported as 500 instead of 400. This is a known gap; check the request body and the `content-type: application/json` header.

## Uninstall

1. Stop the API and web processes (Ctrl+C in their terminals) and remove any refresh schedule you created.
2. Back up any database you want to keep (see [Data storage and backup](#data-storage-and-backup)).
3. If you installed Playwright browsers for the e2e tests, remove them from inside the repository with `npx playwright uninstall`.
4. Delete the database files: `packages/server/data/` by default, plus any file you set in `DATABASE_PATH`, including its `-wal` and `-shm` files. Deletion is permanent, so check each path before you delete it.
5. Delete the repository folder, which also removes `node_modules` and the build output.
6. Clear the site data for `localhost:5173` (and `localhost:4173` if you used preview) in each browser to remove the `zdc.settings.v1` setting.

The project installs no global packages or services.
