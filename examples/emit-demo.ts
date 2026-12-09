/**
 * Smoke demo: emit a few audit events via the SDK.
 *
 *   pnpm --filter @auditsdk/sdk build
 *   pnpm exec tsx examples/emit-demo.ts
 */
import { AuditClient } from "../packages/sdk/src/client";

async function main() {
  const client = new AuditClient({
    endpoint: process.env.API_URL ?? "http://localhost:3001",
    // Prefer a key from the setup wizard / Settings. Env bootstrap keys
    // only work when the api_keys collection is empty.
    apiKey: process.env.API_KEY ?? "dev-ingest-key",
    source: "urn:service:demo-app",
    tenantId: process.env.AUDIT_PROJECT_ID ?? "demo",
    flushIntervalMs: 0,
  });

  await client.success("user.login", {
    type: "com.demo.user.login",
    actor: {
      id: "user-42",
      type: "user",
      email: "alice@example.com",
      ip: "203.0.113.10",
    },
    metadata: { method: "password" },
  });

  await client.success("user.update", {
    type: "com.demo.user.updated",
    actor: { id: "admin-1", type: "user", name: "Admin" },
    target: { id: "user-42", type: "user", name: "Alice" },
    changes: [
      { field: "role", before: "viewer", after: "editor" },
      { field: "password", before: "old", after: "should-be-redacted" },
    ],
    correlation_id: "corr-demo-1",
  });

  await client.failure("user.delete", {
    type: "com.demo.user.delete",
    actor: { id: "admin-1", type: "user" },
    target: { id: "user-99", type: "user" },
    status_detail: "insufficient privileges",
  });

  await client.flush();
  await client.close();
  console.log("Emitted 3 demo events");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
