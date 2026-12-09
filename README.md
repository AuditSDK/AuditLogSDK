# AuditLogSDK

**Bull Board for audit logs** — spin up a console, open the UI, and watch every login, permission change, and failed action in one place.

Self-host today. **Managed cloud coming soon** (same SDK — change only the URL and API key).

## The experience

| You do | You get |
|---|---|
| `docker compose up` | Live investigation dashboard at http://localhost:3000 |
| `npm i @auditsdk/sdk` in your apps | Events stream into that console automatically |
| Filter by activity, date, actor, status | Trace incidents without digging through app logs |

Same mental model as queue UIs (Bull Board, Arena, etc.): **one ops console**, your services just publish into it.

```
Your apps  ──@auditsdk/sdk──▶  Audit console (API + worker + UI)
                                      │
                               search · timeline · integrity
```

## Quick start (self-host like a service)

**You need:** Docker Engine + Compose v2, ~2 GB RAM free, ports `3000`/`3001` open. Compose runs Mongo, Redis, API, worker, and the dashboard for you. Full checklist: [Self-hosting requirements](docs/SELF_HOSTING.md#requirements).

```bash
git clone https://github.com/AuditSDK/AuditLogSDK.git
cd AuditLogSDK
docker compose up --build
```

Open **http://localhost:3000** — complete the first-run wizard (project + admin), copy the starter API keys, then sign in to the board.

| Surface | URL |
|---|---|
| Dashboard (the console) | http://localhost:3000 |
| Ingest / query API | http://localhost:3001 |

Wire an app with a key from **Settings → API keys** (and the project id as `tenantId`):

```bash
npm install @auditsdk/sdk @auditsdk/schema
```

```ts
import { AuditClient } from "@auditsdk/sdk";

const audit = new AuditClient({
  endpoint: "http://localhost:3001",
  apiKey: process.env.AUDIT_API_KEY!, // ask_ingest_… from Settings
  source: "urn:service:billing",
  tenantId: process.env.AUDIT_PROJECT_ID!, // project id from Settings
});

await audit.success("invoice.void", {
  actor: { id: "user-1", type: "user" },
  target: { id: "inv_123", type: "invoice" },
  changes: [{ field: "status", before: "open", after: "void" }],
});

await audit.close();
```

Refresh Investigate — the event is there (filters, timeline, integrity check).

## Deployment options

| Option | Status | What you run |
|---|---|---|
| **Self-hosted console** | Available now | One Compose stack (or api + worker + dashboard) |
| **Managed cloud** | Coming soon | Nothing — point the SDK at the cloud URL |

When cloud launches: keep the same `@auditsdk/sdk` code; only swap `AUDIT_API_URL` + `AUDIT_API_KEY`.

## Docs

- **[Self-hosting](docs/SELF_HOSTING.md)** — Compose, env vars, production checklist  
- **[Integration](docs/INTEGRATION.md)** — emit events from any Node/TS app  
- **[Publishing](docs/PUBLISHING.md)** — npm release process  

## What you get in the console

- Activity / type / status / date-range filters  
- Event timeline + detail view  
- Tamper-evident hash-chain verification  
- Tenant isolation + sensitive-field redaction  

## Packages

| Package | Role |
|---|---|
| [`@auditsdk/sdk`](https://www.npmjs.com/package/@auditsdk/sdk) | Emit events from your services |
| [`@auditsdk/schema`](https://www.npmjs.com/package/@auditsdk/schema) | Types, validation, integrity helpers |

## License

MIT
