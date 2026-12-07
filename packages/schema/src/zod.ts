import { z } from "zod";

/** Optional string that tolerates BSON null from MongoDB round-trips. */
const optStr = z.string().nullish().transform((v) => v ?? undefined);
const optEmail = z
  .string()
  .email()
  .nullish()
  .transform((v) => v ?? undefined);

export const ActorSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["user", "service", "system", "api_key"]),
  name: optStr,
  email: optEmail,
  ip: optStr,
  user_agent: optStr,
  session_id: optStr,
  roles: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
});

export const TargetSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  name: optStr,
  labels: z
    .record(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
});

export const FieldChangeSchema = z.object({
  field: z.string().min(1),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
});

export const IntegrityMetaSchema = z.object({
  event_hash: z.string().regex(/^[a-f0-9]{64}$/),
  prev_hash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  sequence: z.number().int().nonnegative(),
});

export const AuditDataSchema = z.object({
  activity_name: z.string().min(1),
  activity_id: z
    .number()
    .int()
    .nullish()
    .transform((v) => v ?? undefined),
  category_name: optStr,
  class_name: optStr,
  severity: z
    .enum(["informational", "low", "medium", "high", "critical"])
    .nullish()
    .transform((v) => v ?? undefined),
  status: z.enum(["success", "failure", "unknown"]),
  status_code: optStr,
  status_detail: optStr,
  tenant_id: z.string().min(1),
  actor: ActorSchema,
  target: TargetSchema.nullish().transform((v) => v ?? undefined),
  changes: z
    .array(FieldChangeSchema)
    .nullish()
    .transform((v) => v ?? undefined),
  metadata: z
    .record(z.unknown())
    .nullish()
    .transform((v) => v ?? undefined),
  correlation_id: optStr,
  request_id: optStr,
  redacted_fields: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
  integrity: IntegrityMetaSchema.nullish().transform((v) => v ?? undefined),
});

export const AuditEventSchema = z.object({
  specversion: z.literal("1.0"),
  id: z.string().uuid(),
  source: z.string().min(1),
  type: z.string().min(1),
  time: z.string().datetime({ offset: true }),
  datacontenttype: z.literal("application/json"),
  subject: optStr,
  data: AuditDataSchema,
});

export const AuditEventInputSchema = z.object({
  id: z.string().uuid().optional(),
  source: z.string().min(1),
  type: z.string().min(1),
  time: z.string().datetime({ offset: true }).optional(),
  subject: optStr,
  data: AuditDataSchema.omit({ integrity: true }),
});

/** Accept ISO datetime or YYYY-MM-DD (start/end of day UTC). */
function dateBound(kind: "from" | "to") {
  return z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value) return undefined;
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return kind === "from"
          ? `${value}T00:00:00.000Z`
          : `${value}T23:59:59.999Z`;
      }
      const parsed = z.string().datetime({ offset: true }).safeParse(value);
      if (!parsed.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Expected YYYY-MM-DD or ISO-8601 datetime",
        });
        return z.NEVER;
      }
      return parsed.data;
    });
}

export const AuditQuerySchema = z.object({
  tenant_id: z.string().min(1),
  from: dateBound("from"),
  to: dateBound("to"),
  actor_id: z.string().optional(),
  target_id: z.string().optional(),
  activity_name: z.string().optional(),
  type: z.string().optional(),
  status: z.enum(["success", "failure", "unknown"]).optional(),
  correlation_id: z.string().optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
