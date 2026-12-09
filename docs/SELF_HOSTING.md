# Self-hosting the Audit console

Think **Bull Board, but for audit trails**: you run one stack, open a UI, and every service that uses `@auditsdk/sdk` feeds that console.

**Self-host now.** A **managed cloud console is coming soon** — same SDK; only the endpoint and API key change.

---

## Requirements

### Recommended path (Docker Compose)

You only need these on the host:

| Requirement | Notes |
|---|---|
| **Docker Engine** | 24+ recommended |
| **Docker Compose** | v2 (`docker compose`) |
| **Open ports** | `3000` (dashboard), `3001` (API). Compose also binds `27017` (Mongo) and `6379` (Redis) locally — lock those down or don’t publish them in production |
| **Disk** | ~2 GB free for images + Mongo data volume; more as audit volume grows |
| **RAM** | ~2 GB available for a light single-host deploy; 4 GB+ if you expect steady ingest |
| **CPU** | 1–2 cores is enough to start; scale worker/API replicas as traffic grows |

Compose brings **MongoDB**, **Redis**, **API**, **worker**, and **dashboard** for you — you do not install those separately for the default path.

**Production extras (not required for local try-out):**

- TLS termination (reverse proxy / load balancer) in front of `:3000` and `:3001`
- Strong `API_KEY_PEPPER` and `ADMIN_SESSION_SECRET` (see Configuration)
- Backups for the Mongo volume
- Firewall / private network so Mongo and Redis are not public

### Without Docker (dev / custom deploy)

| Requirement | Notes |
|---|---|
| **Node.js** | 22+ (matches the image) |
| **pnpm** | 9+ (`corepack enable`) |
| **MongoDB** | 7+ reachable via `MONGO_URL` |
| **Redis** | 7+ reachable via `REDIS_URL` (or set `STREAM_DRIVER=mongo` only as a fallback) |

Then build and run `api`, `worker`, and `dashboard` yourself (see [Dev mode](#dev-mode-without-rebuilding-images)).

### Integrating apps

Any service that emits events needs:

- Network reachability to the Audit **API** (`AUDIT_API_URL`)
- An **ingest API key** and **project id** from the console Settings (or the setup wizard)

The SDK is TypeScript/Node today (`@auditsdk/sdk`). Emit from backends/workers — not from public browser code.

---

## 60-second start

```bash
git clone https://github.com/AuditSDK/AuditLogSDK.git
cd AuditLogSDK
docker compose up --build
```

Open **http://localhost:3000**.

On first visit the **setup wizard** runs:

1. Create your first **project** workspace  
2. Create the **admin** email/password  
3. Copy the starter **ingest** and **query** API keys (shown once)

Then sign in and use Investigate / Integrity / Settings. API is on **http://localhost:3001** for your apps.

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
| **api** | Ingest + query + admin/setup | `3001` |
| **worker** | Stream → append-only Mongo store | — |
| **mongo** | Storage (events + admins/projects/keys) | `27017` |
| **redis** | Event stream | `6379` |

You don’t manage those pieces separately for the default experience — Compose is the unit of deployment, like running a queue UI against Redis.

---

## Connect your services

After the wizard, paste a project **ingest** key into your app env (Settings → API keys to mint more):

```bash
npm install @auditsdk/sdk @auditsdk/schema
```

```ts
import { AuditClient } from "@auditsdk/sdk";

const audit = new AuditClient({
  endpoint: process.env.AUDIT_API_URL ?? "http://localhost:3001",
  apiKey: process.env.AUDIT_API_KEY!, // ask_ingest_… from Settings
  source: "urn:service:orders-api",
  tenantId: process.env.AUDIT_PROJECT_ID!, // project id from Settings
});

await audit.success("order.cancel", {
  actor: { id: userId, type: "user" },
  target: { id: orderId, type: "order" },
});
await audit.close();
```

`tenantId` must match the **project id** the key belongs to (shown in Settings). Full patterns (Express, Nest, Next.js, failures, correlation IDs): [INTEGRATION.md](./INTEGRATION.md).

---

## Auth model

| Who | How |
|---|---|
| **Admins (dashboard)** | Email + password → HTTP-only session cookie |
| **Apps (SDK)** | `Authorization: Bearer <api_key>` from Settings |

API keys are stored hashed (`API_KEY_PEPPER`). The full secret is shown **once** at creation. Scopes: `ingest`, `query`, `verify`.

Env `AUDIT_API_KEYS` remains a **bootstrap fallback only when the DB has no keys** (local hacking before/without the wizard). After setup, DB keys are the source of truth.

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

Open http://localhost:3000 → wizard → create keys → emit with the ingest key → events appear under Investigate.

---

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `STREAM_DRIVER` | `redis` | Use `mongo` only if Redis isn’t available |
| `REDIS_URL` | `redis://localhost:6379` | |
| `MONGO_URL` | `mongodb://localhost:27017` | |
| `MONGO_DB` | `auditlog` | |
| `PORT` | `3001` | API |
| `AUDIT_API_KEYS` | built-in `dev-*` | Empty-DB fallback only |
| `API_KEY_PEPPER` | dev default | **Change in production** |
| `ADMIN_SESSION_SECRET` | dev default | **Change in production** |
| `CORS_ORIGIN` | `http://localhost:3000` | |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Browser → API (rewrites also proxy `/v1`) |
| `API_INTERNAL_URL` | same as API | Server-side / middleware → API (Compose: `http://api:3001`) |

---

## Production checklist

- [ ] Complete the setup wizard (don’t rely on `dev-*` env keys)
- [ ] Strong `API_KEY_PEPPER` and `ADMIN_SESSION_SECRET`
- [ ] TLS in front of UI + API (`Secure` cookies in production)
- [ ] Redis stream driver (not Mongo outbox)
- [ ] CORS locked to your dashboard origin
- [ ] Mongo backups + retention plan
- [ ] Separate ingest vs query keys per app
- [ ] Periodic integrity checks (`/integrity` in the UI)

---

## Managed cloud (coming soon)

Same experience as this console, hosted for you:

1. Keep `@auditsdk/sdk` / `@auditsdk/schema`
2. Set cloud `AUDIT_API_URL` + API key from the hosted Settings
3. Open the hosted board instead of localhost:3000

Until then, **Compose self-host is the supported path**.
