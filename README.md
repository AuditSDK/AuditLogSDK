# AuditLogSDK

Open-source audit logging platform: one event schema, easy ingest via SDK, stream/process at scale, tamper-evident storage, and an investigation UI.

**Self-host today.** A **managed cloud option is coming soon** — same SDK; you’ll only change the API URL and key.

## Value

- Faster incident response with full event traceability
- Compliance-ready append-only audit trails
- Better insights into user and service behavior
- Improved security posture via redaction, tenant isolation, and hash-chain integrity

## Deployment options

| Option | Status | What you run |
|---|---|---|
| **Self-hosted** | Available now | API, worker, dashboard, MongoDB, Redis |
| **Managed cloud** | Coming soon | Nothing — point the SDK at the cloud endpoint |

- Full self-host guide: **[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)**
- App integration guide: **[docs/INTEGRATION.md](docs/INTEGRATION.md)**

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

## Install the SDK (any Node/TypeScript app)

```bash
npm install @auditsdk/sdk @auditsdk/schema
```

```ts
import { AuditClient } from "@auditsdk/sdk";

const audit = new AuditClient({
  endpoint: process.env.AUDIT_API_URL!, // self-hosted or future cloud URL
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

## Quick start — self-host locally

```bash
git clone https://github.com/AuditSDK/AuditLogSDK.git
cd AuditLogSDK
pnpm install && pnpm build
docker compose up -d mongo redis

# terminal 1 — API
STREAM_DRIVER=redis pnpm --filter @auditsdk/api dev

# terminal 2 — worker
STREAM_DRIVER=redis pnpm --filter @auditsdk/worker dev

# terminal 3 — dashboard
pnpm --filter @auditsdk/dashboard dev
```

| Service | URL |
|---|---|
| API | http://localhost:3001 |
| Dashboard | http://localhost:3000 |

Default local keys (tenant `demo`): `dev-ingest-key` (ingest), `dev-query-key` (query/verify), `dev-admin-key` (all).

```bash
pnpm demo:emit
pnpm smoke
```

Or bring everything up with Compose: `docker compose up --build`.

Details, env vars, and production checklist: **[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)**.

## Managed cloud (coming soon)

When cloud launches you will:

1. Keep `@auditsdk/sdk` / `@auditsdk/schema` unchanged.
2. Set `AUDIT_API_URL` to the cloud endpoint and use a cloud-issued API key.
3. Optionally stop running the self-hosted stack.

Announcements will land in this repo and on the [@auditsdk](https://www.npmjs.com/org/auditsdk) npm packages.

## Monorepo

```
apps/api          Ingest + query API
apps/worker       Stream → MongoDB processor
apps/dashboard    Investigation UI
packages/schema   → @auditsdk/schema
packages/sdk      → @auditsdk/sdk
docs/SELF_HOSTING.md
docs/INTEGRATION.md
docs/PUBLISHING.md
```

## Security fundamentals

- Tenant isolation via API keys
- Automatic sensitive-field redaction
- Append-only storage + per-tenant SHA-256 hash chain
- Scoped keys: ingest vs query/verify

## License

MIT
