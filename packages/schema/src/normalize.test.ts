import { describe, expect, it } from "vitest";
import { normalizeAuditEvent, AuditValidationError } from "./normalize";
import {
  attachIntegrity,
  verifyEventHash,
  verifyHashChain,
} from "./integrity";

const baseInput = {
  source: "urn:service:test",
  type: "com.example.user.updated",
  data: {
    activity_name: "user.update",
    category_name: "identity",
    class_name: "account_change",
    status: "success" as const,
    tenant_id: "tenant-1",
    actor: { id: "user-1", type: "user" as const, email: "a@example.com" },
    target: { id: "user-2", type: "user", name: "Bob" },
    changes: [
      { field: "role", before: "viewer", after: "admin" },
      { field: "password", before: "old", after: "new-secret" },
    ],
    metadata: { token: "super-secret", note: "ok" },
  },
};

describe("normalizeAuditEvent", () => {
  it("fills CloudEvents defaults and redacts secrets", () => {
    const event = normalizeAuditEvent(baseInput);
    expect(event.specversion).toBe("1.0");
    expect(event.datacontenttype).toBe("application/json");
    expect(event.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(event.data.changes?.[1]?.after).toBe("[REDACTED]");
    expect(event.data.metadata?.token).toBe("[REDACTED]");
    expect(event.data.metadata?.note).toBe("ok");
    expect(event.data.redacted_fields?.length).toBeGreaterThan(0);
  });

  it("rejects invalid input", () => {
    expect(() =>
      normalizeAuditEvent({
        ...baseInput,
        data: { ...baseInput.data, tenant_id: "" },
      }),
    ).toThrow(AuditValidationError);
  });
});

describe("integrity", () => {
  it("builds a verifiable hash chain", () => {
    const e1 = attachIntegrity(normalizeAuditEvent(baseInput), null);
    const e2 = attachIntegrity(
      normalizeAuditEvent({
        ...baseInput,
        type: "com.example.user.login",
        data: {
          ...baseInput.data,
          activity_name: "user.login",
          changes: undefined,
          metadata: undefined,
        },
      }),
      e1.data.integrity!,
    );

    expect(verifyEventHash(e1)).toBe(true);
    expect(verifyEventHash(e2)).toBe(true);
    expect(verifyHashChain([e1, e2])).toEqual({ valid: true, checked: 2 });

    const tampered = structuredClone(e2);
    tampered.data.activity_name = "tampered";
    expect(verifyEventHash(tampered)).toBe(false);
  });
});
