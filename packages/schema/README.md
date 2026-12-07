# `@auditsdk/schema`

Canonical audit event types, Zod validators, JSON Schema, redaction, and tamper-evident hash helpers.

```ts
import { normalizeAuditEvent, attachIntegrity } from "@auditsdk/schema";

const event = normalizeAuditEvent({
  source: "urn:service:api",
  type: "com.acme.user.updated",
  data: {
    activity_name: "user.update",
    status: "success",
    tenant_id: "acme",
    actor: { id: "u1", type: "user" },
  },
});
```

JSON Schema export: `@auditsdk/schema/json-schema`
