# `@auditlog/schema`

Canonical audit event types, Zod validators, JSON Schema, redaction, and tamper-evident hash helpers.

```ts
import { normalizeAuditEvent, attachIntegrity } from "@auditlog/schema";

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

JSON Schema export: `@auditlog/schema/json-schema`
