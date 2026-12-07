# `@auditsdk/sdk`

TypeScript client for emitting CloudEvents-compatible audit events into an AuditLog platform.

## Install

```bash
npm install @auditsdk/sdk @auditsdk/schema
# or
pnpm add @auditsdk/sdk @auditsdk/schema
```

## Quick start

```ts
import { AuditClient } from "@auditsdk/sdk";

const audit = new AuditClient({
  endpoint: process.env.AUDIT_API_URL!,      // e.g. https://audit.example.com
  apiKey: process.env.AUDIT_API_KEY!,        // ingest-scoped key
  source: "urn:service:billing-api",
  tenantId: "acme-prod",
});

await audit.success("invoice.void", {
  actor: { id: "user_123", type: "user", email: "ops@acme.com" },
  target: { id: "inv_9", type: "invoice" },
  changes: [{ field: "status", before: "open", after: "void" }],
});

await audit.close(); // flushes remaining buffered events
```

See the repository docs:

- [Integration guide](../../docs/INTEGRATION.md)
- [Publishing guide](../../docs/PUBLISHING.md)
