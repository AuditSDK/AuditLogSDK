# AuditLogSDK

Open-source, self-hostable audit logging platform: one event schema, easy ingest via SDK, stream/process at scale, tamper-evident storage, and an investigation UI.

## Value

- Faster incident response with full event traceability
- Compliance-ready append-only audit trails
- Better insights into user and service behavior
- Improved security posture via redaction, tenant isolation, and hash-chain integrity

## Architecture

```
Your app ──▶ @auditsdk/sdk ──▶ NestJS API (/v1/events)
                                   │
                                   ▼
                         Redis Streams (or Mongo outbox)
                                   │
                                   ▼
                                Worker
                                   │
                                   ▼
                          MongoDB (append-only)
                                   │
                                   ▼
                         Investigation dashboard
```

## Monorepo

```
apps/
  api/         Ingest + query API
  worker/      Stream → MongoDB processor
  dashboard/   Investigation UI (filters, timeline, integrity)
packages/
  schema/      Types, Zod, JSON Schema, redaction, integrity  → @auditsdk/schema
  sdk/         Developer client                              → @auditsdk/sdk
  streaming/   Publisher/consumer (Redis + Mongo outbox)
  storage/     AuditStorage + MongoDB
docs/
  INTEGRATION.md   How to use the SDK in any project
  PUBLISHING.md    How/where to publish packages
```

## Quick start (local platform)

```bash
pnpm install
pnpm build
docker compose up -d mongo redis   # or use existing Mongo; STREAM_DRIVER=mongo if no Redis

STREAM_DRIVER=mongo pnpm --filter @auditsdk/api dev
STREAM_DRIVER=mongo pnpm --filter @auditsdk/worker dev
pnpm --filter @auditsdk/dashboard dev
```

- API: http://localhost:3001  
- Dashboard: http://localhost:3000  

Default keys (tenant `demo`): `dev-ingest-key`, `dev-query-key`, `dev-admin-key`.

```bash
pnpm demo:emit
pnpm smoke
```

## Integrate into your app

```bash
npm install @auditsdk/sdk @auditsdk/schema
```

```ts
import { AuditClient } from "@auditsdk/sdk";

const audit = new AuditClient({
  endpoint: process.env.AUDIT_API_URL!,
  apiKey: process.env.AUDIT_API_KEY!,
  source: "urn:service:billing",
  tenantId: "acme-prod",
});

await audit.success("invoice.void", {
  actor: { id: "user-1", type: "user" },
  target: { id: "inv_123", type: "invoice" },
  changes: [{ field: "status", before: "open", after: "void" }],
});

await audit.close();
```

**Full guide:** [docs/INTEGRATION.md](docs/INTEGRATION.md)  
**Publish to npm / GHCR:** [docs/PUBLISHING.md](docs/PUBLISHING.md)

## Dashboard filters

- Activity dropdown (from live facets)
- Event type dropdown
- Status
- From / to date (day or range)
- Actor ID + free-text search

API: `GET /v1/meta/facets`, `GET /v1/events?from=YYYY-MM-DD&to=YYYY-MM-DD&activity_name=...`

## Security fundamentals

- Tenant isolation via API keys
- Automatic sensitive-field redaction
- Append-only storage + per-tenant SHA-256 hash chain
- Scoped keys: ingest vs query/verify

## License

MIT
