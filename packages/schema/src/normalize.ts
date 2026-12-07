import { randomUUID } from "node:crypto";
import { AuditEventInputSchema, AuditEventSchema } from "./zod";
import { redactSensitive } from "./redact";
import type { AuditEvent, AuditEventInput } from "./types";

export class AuditValidationError extends Error {
  constructor(
    message: string,
    public readonly issues: unknown,
  ) {
    super(message);
    this.name = "AuditValidationError";
  }
}

/**
 * Validate client input, apply defaults, redact sensitive fields,
 * and return a CloudEvents-normalized AuditEvent (without integrity).
 */
export function normalizeAuditEvent(
  input: AuditEventInput,
  options: { extraRedactKeys?: string[] } = {},
): AuditEvent {
  const parsed = AuditEventInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AuditValidationError(
      "Invalid audit event input",
      parsed.error.flatten(),
    );
  }

  const value = parsed.data;
  const { value: redactedData, redacted_fields } = redactSensitive(
    value.data,
    options.extraRedactKeys,
  );

  const event: AuditEvent = {
    specversion: "1.0",
    id: value.id ?? randomUUID(),
    source: value.source,
    type: value.type,
    time: value.time ?? new Date().toISOString(),
    datacontenttype: "application/json",
    subject: value.subject ?? redactedData.target?.id,
    data: {
      ...redactedData,
      redacted_fields:
        redacted_fields.length > 0 ? redacted_fields : undefined,
    },
  };

  const finalCheck = AuditEventSchema.safeParse(event);
  if (!finalCheck.success) {
    throw new AuditValidationError(
      "Normalized event failed schema validation",
      finalCheck.error.flatten(),
    );
  }

  return finalCheck.data;
}

export function validateAuditEvent(event: unknown): AuditEvent {
  const parsed = AuditEventSchema.safeParse(event);
  if (!parsed.success) {
    throw new AuditValidationError(
      "Invalid audit event",
      parsed.error.flatten(),
    );
  }
  return parsed.data;
}
