# Integrating AuditLog into any application

This guide shows how to emit audit events from your product using `@auditsdk/sdk`.

Mental model: your apps are producers (like Bull producers); the **Audit console** (self-hosted via Compose, or cloud soon) is the board you open to inspect everything.

## What you need

1. **An AuditLog API endpoint** — [self-host now](./SELF_HOSTING.md); **managed cloud coming soon**
2. **An ingest API key** from the console Settings (or starter keys from the setup wizard)
3. **The TypeScript SDK** in your application

```
Your app  ──@auditsdk/sdk──▶  AuditLog API  ──stream──▶  Worker  ──▶  MongoDB
                                                                  │
                                                         Investigation UI
```

---

## 1. Install the SDK

```bash
npm install @auditsdk/sdk @auditsdk/schema
# pnpm add @auditsdk/sdk @auditsdk/schema
# yarn add @auditsdk/sdk @auditsdk/schema
```

Until packages are published to npm, install from the monorepo path or a git tag:

```bash
# local monorepo (during development)
pnpm add @auditsdk/sdk@workspace:* @auditsdk/schema@workspace:*

# or from GitHub after you push tags
npm install github:AuditSDK/AuditLogSDK#v0.1.0
```

---

## 2. Configure environment variables

```bash
AUDIT_API_URL=https://audit.example.com   # or http://localhost:3001
AUDIT_API_KEY=ask_ingest_…                # from Settings (shown once at create)
AUDIT_PROJECT_ID=prj_…                    # project id (= tenant_id on events)
AUDIT_SOURCE=urn:service:billing-api
```

Never ship ingest keys in browser code. Emit audits from your **backend**, workers, or trusted services. The dashboard uses admin email/password sessions — not SDK keys.

---

## 3. Create a shared client

```ts
// src/lib/audit.ts
import { AuditClient } from "@auditsdk/sdk";

export const audit = new AuditClient({
  endpoint: process.env.AUDIT_API_URL!,
  apiKey: process.env.AUDIT_API_KEY!,
  source: process.env.AUDIT_SOURCE ?? "urn:service:app",
  tenantId: process.env.AUDIT_PROJECT_ID!,
  batchSize: 20,          // auto-flush after N events
  flushIntervalMs: 2000,  // and/or every 2s
});
```

Call `await audit.close()` on process shutdown so buffered events are flushed.

---

## 4. Emit events on meaningful actions

### Successful action

```ts
await audit.success("user.role_change", {
  type: "com.acme.user.role_changed",
  actor: {
    id: req.user.id,
    type: "user",
    email: req.user.email,
    ip: req.ip,
    roles: req.user.roles,
  },
  target: { id: targetUser.id, type: "user", name: targetUser.name },
  changes: [
    { field: "role", before: "viewer", after: "admin" },
  ],
  correlation_id: req.id,
  metadata: { ticket: "SEC-123" },
});
```

### Failed / denied action

```ts
await audit.failure("user.delete", {
  type: "com.acme.user.delete",
  actor: { id: req.user.id, type: "user" },
  target: { id: userId, type: "user" },
  status_detail: "insufficient privileges",
});
```

### Full control with `emit`

```ts
await audit.emit({
  type: "com.acme.payment.captured",
  subject: paymentId,
  data: {
    activity_name: "payment.capture",
    category_name: "finance",
    class_name: "transaction",
    severity: "medium",
    status: "success",
    tenant_id: "acme-prod", // optional if client has tenantId
    actor: { id: "svc_payments", type: "service" },
    target: { id: paymentId, type: "payment" },
  },
}, { flush: true });
```

Sensitive fields such as `password`, `token`, `api_key`, and similar keys are **automatically redacted** before events leave the SDK/API.

---

## 5. Framework recipes

### Express / Fastify / NestJS

Create the client once at boot. Emit inside route handlers or domain services after the business action succeeds or fails. Flush on `SIGINT` / `SIGTERM`.

```ts
process.on("SIGTERM", async () => {
  await audit.close();
  process.exit(0);
});
```

### Next.js (App Router)

Emit only from **Server Actions**, Route Handlers, or Node runtime code — not from client components.

```ts
"use server";
import { audit } from "@/lib/audit";

export async function updateProfile(formData: FormData) {
  // ... mutate DB ...
  await audit.success("profile.update", {
    actor: { id: session.userId, type: "user" },
    target: { id: session.userId, type: "user" },
    changes: [{ field: "displayName", after: String(formData.get("name")) }],
  });
}
```

### Background jobs / workers

Use the same client. Prefer `{ flush: true }` after each job batch so events are not lost if the worker exits.

---

## 6. Event design guidelines

| Field | Guidance |
|---|---|
| `activity_name` | Stable verb noun, e.g. `user.login`, `invoice.void` |
| `type` | Reverse-DNS CloudEvents type, e.g. `com.acme.user.login` |
| `source` | Stable service URN, e.g. `urn:service:billing-api` |
| `actor` | Who did it (user, service, system, api_key) |
| `target` | What was affected |
| `changes` | Before/after for mutable fields |
| `correlation_id` | Tie related events across services |

Do **not** put secrets, raw card numbers, or session tokens in metadata. Redaction is a safety net, not a license to log secrets.

---

## 7. Query and investigate

With a **query**-scoped API key:

```bash
# search
curl -H "Authorization: Bearer $AUDIT_QUERY_KEY" \
  "$AUDIT_API_URL/v1/events?activity_name=user.login&from=2026-12-01&to=2026-12-07"

# facets for UI dropdowns
curl -H "Authorization: Bearer $AUDIT_QUERY_KEY" \
  "$AUDIT_API_URL/v1/meta/facets"

# integrity
curl -H "Authorization: Bearer $AUDIT_QUERY_KEY" \
  "$AUDIT_API_URL/v1/integrity/verify"
```

Or use the Investigation dashboard (`apps/dashboard`) for filters, timelines, and chain verification.

---

## 8. Self-host the platform (available now)

Follow the full guide: **[SELF_HOSTING.md](./SELF_HOSTING.md)**.

Short version:

```bash
git clone https://github.com/AuditSDK/AuditLogSDK.git
cd AuditLogSDK
pnpm install && pnpm build
docker compose up -d mongo redis

STREAM_DRIVER=redis pnpm --filter @auditsdk/api dev
STREAM_DRIVER=redis pnpm --filter @auditsdk/worker dev
pnpm --filter @auditsdk/dashboard dev
```

Point your app’s `AUDIT_API_URL` at the API (`http://localhost:3001` locally).

**Managed cloud is coming soon** — same SDK; you will only change `AUDIT_API_URL` and `AUDIT_API_KEY`.

---

## 9. Checklist before production

- [ ] Ingest keys only on servers; rotate regularly
- [ ] One `source` URN per service
- [ ] Consistent `activity_name` vocabulary across teams
- [ ] `correlation_id` / `request_id` for cross-service traces
- [ ] Graceful shutdown flushes the SDK buffer
- [ ] Dashboard or SIEM consumers use query-scoped keys
- [ ] Periodically call `/v1/integrity/verify` (or the Integrity UI)

---

## 10. Schema reference

- TypeScript types + Zod: `@auditsdk/schema`
- JSON Schema: `@auditsdk/schema/json-schema`
- Envelope: CloudEvents 1.0 compatible
- Classification fields: OCSF-inspired (mapping only; not claiming OCSF compliance)

For publishing the packages themselves, see [PUBLISHING.md](./PUBLISHING.md).
