# Self-hosting the Audit console

Think **Bull Board, but for audit trails**: you run one stack, open a UI, and every service that uses `@auditsdk/sdk` feeds that console.

**Self-host now.** A **managed cloud console is coming soon** — same SDK; only the endpoint and API key change.

---

## 60-second start

```bash
git clone https://github.com/AuditSDK/AuditLogSDK.git
cd AuditLogSDK
docker compose up --build
```

Open **http://localhost:3000**.

That’s the product surface. API is on **http://localhost:3001** for your apps to ingest into.

```
┌─────────────┐     ┌──────────────────────────────────┐
│ Your apps   │────▶│  Audit console (Compose stack)   │
│ @auditsdk   │     │  UI :3000  ·  API :3001          │
└─────────────┘     └──────────────────────────────────┘
```

---

## What Compose runs for you

| Service | Role | Port |
|---|---|---|
| **dashboard** | Investigation UI (the “board”) | `3000` |
| **api** | Ingest + query | `3001` |
| **worker** | Stream → append-only Mongo store | — |
| **mongo** | Storage | `27017` |
| **redis** | Event stream | `6379` |

You don’t manage those pieces separately for the default experience — Compose is the unit of deployment, like running a queue UI against Redis.

---

## Connect your services

```bash
npm install @auditsdk/sdk @auditsdk/schema
```

```ts
import { AuditClient } from "@auditsdk/sdk";

const audit = new AuditClient({
  endpoint: process.env.AUDIT_API_URL ?? "http://localhost:3001",
  apiKey: process.env.AUDIT_API_KEY ?? "dev-ingest-key",
  source: "urn:service:orders-api",
  tenantId: "demo",
});

await audit.success("order.cancel", {
  actor: { id: userId, type: "user" },
  target: { id: orderId, type: "order" },
});
await audit.close();
```

Full patterns (Express, Nest, Next.js, failures, correlation IDs): [INTEGRATION.md](./INTEGRATION.md).

---

## Local keys (dev only)

Tenant `demo`:

| Key | Use like |
|---|---|
| `dev-ingest-key` | App → console (write) |
| `dev-query-key` | Read/search/verify |
| `dev-admin-key` | Dashboard default |

Production: set `AUDIT_API_KEYS` as `key:tenantId:scopes:name` (scopes: `ingest`, `query`, `verify`, pipe-separated).

Never put ingest keys in the browser. The dashboard should use a query key.

---

## Dev mode (without rebuilding images)

If you’re hacking on the console itself:

```bash
pnpm install && pnpm build
docker compose up -d mongo redis

STREAM_DRIVER=redis pnpm --filter @auditsdk/api dev
STREAM_DRIVER=redis pnpm --filter @auditsdk/worker dev
pnpm --filter @auditsdk/dashboard dev
```

---

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `STREAM_DRIVER` | `redis` | Use `mongo` only if Redis isn’t available |
| `REDIS_URL` | `redis://localhost:6379` | |
| `MONGO_URL` | `mongodb://localhost:27017` | |
| `MONGO_DB` | `auditlog` | |
| `PORT` | `3001` | API |
| `AUDIT_API_KEYS` | built-in `dev-*` | Replace in production |
| `CORS_ORIGIN` | `http://localhost:3000` | |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Dashboard → API |
| `NEXT_PUBLIC_API_KEY` | `dev-admin-key` | Query-scoped for UI |

---

## Production checklist

- [ ] Real `AUDIT_API_KEYS` (no `dev-*`)
- [ ] TLS in front of UI + API
- [ ] Redis stream driver (not Mongo outbox)
- [ ] CORS locked to your dashboard origin
- [ ] Mongo backups + retention plan
- [ ] Separate ingest vs query keys
- [ ] Periodic integrity checks (`/integrity` in the UI)

---

## Managed cloud (coming soon)

Same experience as this console, hosted for you:

1. Keep `@auditsdk/sdk` / `@auditsdk/schema`
2. Set cloud `AUDIT_API_URL` + API key
3. Open the hosted board instead of localhost:3000

Until then, **Compose self-host is the supported path**.
