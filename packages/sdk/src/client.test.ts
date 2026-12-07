import { describe, expect, it, vi } from "vitest";
import { AuditClient } from "./client";

describe("AuditClient", () => {
  it("batches and posts events", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 202 }));
    const client = new AuditClient({
      endpoint: "http://localhost:3001",
      apiKey: "test-key",
      source: "urn:service:test",
      tenantId: "t1",
      batchSize: 2,
      flushIntervalMs: 0,
      fetch: fetchMock as unknown as typeof fetch,
    });

    await client.success("user.login", {
      actor: { id: "u1", type: "user" },
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await client.success("user.logout", {
      actor: { id: "u1", type: "user" },
    });
    expect(fetchMock).toHaveBeenCalledOnce();

    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.events).toHaveLength(2);
    expect(body.events[0].data.tenant_id).toBe("t1");

    await client.close();
  });
});
