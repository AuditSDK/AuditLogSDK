# Self-hosting AuditSDK

Run the full AuditLog platform on your own infrastructure today.
A **managed cloud option is coming soon** — same SDK, swap only the API endpoint and API key when it’s available.

```
Your app  ──@auditsdk/sdk──▶  Audit API  ──stream──▶  Worker  ──▶  MongoDB
                                                              │
                                                     Investigation UI
```

---

## What you self-host

| Service | Role | Default port |
|---|---|---|
| `apps/api` | Ingest + query REST API | `3001` |
| `apps/worker` | Consumes the stream and writes append-only events | — |
| `apps/dashboard` | Investigation UI (search, filters, integrity) | `3000` |
| MongoDB | Audit storage + optional outbox stream | `27017` |
| Redis | Event stream (recommended for production) | `6379` |

---

## Option A — Local / Docker Compose (recommended start)

### 1. Clone and install

```bash
git clone https://github.com/AuditSDK/AuditLogSDK.git
cd AuditLogSDK
pnpm install
pnpm build
```

### 2. Start infrastructure

```bash
docker compose up -d mongo redis
```

Wait until both are healthy (`docker compose ps`).

### 3. Run the platform

**Preferred (Redis Streams):**

```bash
# terminal 1
STREAM_DRIVER=redis REDIS_URL=redis://localhost:6379 \
  MONGO_URL=mongodb://localhost:27017 MONGO_DB=auditlog \
  PORT=3001 pnpm --filter @auditsdk/api dev

# terminal 2
STREAM_DRIVER=redis REDIS_URL=redis://localhost:6379 \
  MONGO_URL=mongodb://localhost:27017 MONGO_DB=auditlog \
  pnpm --filter @auditsdk/worker dev

# terminal 3
NEXT_PUBLIC_API_URL=http://localhost:3001 \
  NEXT_PUBLIC_API_KEY=dev-admin-key \
  pnpm --filter @auditsdk/dashboard dev
```

**Without Redis** (Mongo outbox fallback):

```bash
STREAM_DRIVER=mongo MONGO_URL=mongodb://localhost:27017 ...
```

### 4. Verify

| URL | Purpose |
|---|---|
| http://localhost:3001/healthz | API health |
| http://localhost:3000 | Dashboard |
| `pnpm demo:emit` | Emit sample events via SDK |
| `pnpm smoke` | Health + emit + integrity check |

---

## Option B — Full stack with Docker Compose

```bash
docker compose up --build
```

This starts MongoDB, Redis, API, worker, and dashboard.

- API: http://localhost:3001  
- Dashboard: http://localhost:3000  

> Note: the Compose file is oriented toward development. Harden env vars, TLS, and resource limits before production use.

---

## Configuration reference

| Variable | Used by | Default | Notes |
|---|---|---|---|
| `PORT` | api | `3001` | HTTP listen port |
| `MONGO_URL` | api, worker | `mongodb://localhost:27017` | Mongo connection string |
| `MONGO_DB` | api, worker | `auditlog` | Database name |
| `REDIS_URL` | api, worker | `redis://localhost:6379` | Required when `STREAM_DRIVER=redis` |
| `STREAM_DRIVER` | api, worker | `redis` | `redis` or `mongo` |
| `AUDIT_API_KEYS` | api | built-in `dev-*` keys | See below |
| `CORS_ORIGIN` | api | `http://localhost:3000` | Comma-separated origins |
| `NEXT_PUBLIC_API_URL` | dashboard | `http://localhost:3001` | Browser-facing API URL |
| `NEXT_PUBLIC_API_KEY` | dashboard | `dev-admin-key` | Query-scoped key for the UI |

### API keys

Format (comma-separated entries):

```text
key:tenantId:scopes:name
```

Scopes are pipe-separated: `ingest`, `query`, `verify`.

Example production value:

```bash
export AUDIT_API_KEYS="ing_live_xxx:acme:ingest:billing-ingest,qry_live_yyy:acme:query|verify:dashboard"
```

Default local keys (tenant `demo`):

| Key | Scopes |
|---|---|
| `dev-ingest-key` | ingest |
| `dev-query-key` | query, verify |
| `dev-admin-key` | ingest, query, verify |

**Never** put ingest keys in browser code. The dashboard should use a query/verify key only.

---

## Point your application at the self-hosted API

```bash
npm install @auditsdk/sdk @auditsdk/schema
```

```ts
import { AuditClient } from "@auditsdk/sdk";

const audit = new AuditClient({
  endpoint: process.env.AUDIT_API_URL!,   // e.g. http://localhost:3001 or https://audit.internal
  apiKey: process.env.AUDIT_API_KEY!,     // ingest-scoped key
  source: "urn:service:your-app",
  tenantId: "acme-prod",
});
```

Full integration details: [INTEGRATION.md](./INTEGRATION.md).

---

## Production checklist

- [ ] Replace `dev-*` keys with rotated secrets (`AUDIT_API_KEYS`)
- [ ] Use `STREAM_DRIVER=redis` (not Mongo outbox)
- [ ] TLS in front of API and dashboard (reverse proxy / ingress)
- [ ] Restrict CORS to known dashboard origins
- [ ] Back up MongoDB; plan retention/archival
- [ ] Monitor API `/healthz`, worker lag, disk for Mongo/Redis
- [ ] Periodically hit `/v1/integrity/verify` (or the Integrity page)
- [ ] Keep dashboard query keys separate from ingest keys

---

## Managed cloud (coming soon)

A hosted AuditSDK cloud is planned. When it launches:

1. Keep using `@auditsdk/sdk` / `@auditsdk/schema` — **no code rewrite**.
2. Change only:
   - `AUDIT_API_URL` → your cloud endpoint  
   - `AUDIT_API_KEY` → cloud-issued key  
3. You can stop running api/worker/dashboard/Mongo/Redis yourself.

Until then, **self-hosting is the supported path**. Watch the [GitHub repo](https://github.com/AuditSDK/AuditLogSDK) and npm packages for cloud availability announcements.
