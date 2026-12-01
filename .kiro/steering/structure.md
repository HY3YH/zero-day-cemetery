# Structure Steering — Zero-Day Cemetery

```
zero-day-cemetery/
├── .kiro/                      # Kiro steering, spec, hooks (PRESERVE)
│   ├── steering/               # product.md, tech.md, structure.md
│   ├── specs/zero-day-cemetery/ # requirements.md, design.md, tasks.md
│   └── hooks/                  # agent hooks
├── packages/
│   ├── shared/                 # pure domain: types, zod schemas, scoring,
│   │   └── src/                #   simulation, state machine, synthetic data gen
│   ├── server/                 # Fastify API, SQLite persistence, adapters
│   │   └── src/
│   │       ├── adapters/       # NVD, CISA KEV, EPSS, OSV + offline fallback
│   │       ├── db/             # schema + repository layer
│   │       ├── routes/         # REST endpoints
│   │       ├── services/       # application services
│   │       └── ai/             # AI provider abstraction + deterministic fallback
│   └── web/                    # React app
│       └── src/
│           ├── components/     # cemetery canvas, gravestones, panels
│           ├── pages/          # dashboard sections
│           ├── lib/            # api client, hooks, theme
│           └── features/       # per-system UI (cemetery, sim, ai, necromancer...)
└── docs/                       # architecture, ADRs, threat model, API spec, etc.
```

## Naming
- Domain states: SCREAMING_SNAKE_CASE enums shared across layers.
- Files: kebab-case. React components: PascalCase.
- API routes: `/api/<resource>`.
