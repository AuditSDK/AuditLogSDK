/**
 * Canonical audit event types.
 *
 * Envelope: CloudEvents 1.0 compatible.
 * Classification: OCSF-inspired (not claiming OCSF compliance).
 * Extension: actor, target, changes, tenant, outcome, integrity.
 */

export type ActorType = "user" | "service" | "system" | "api_key";
export type AuditStatus = "success" | "failure" | "unknown";
export type Severity = "informational" | "low" | "medium" | "high" | "critical";

export interface Actor {
  id: string;
  type: ActorType;
  name?: string;
  email?: string;
  ip?: string;
  user_agent?: string;
  session_id?: string;
  roles?: string[];
}

export interface Target {
  id: string;
  type: string;
  name?: string;
  labels?: Record<string, string>;
}

export interface FieldChange {
  field: string;
  before?: unknown;
  after?: unknown;
}

export interface IntegrityMeta {
  /** SHA-256 hex of the canonical event payload (excluding integrity itself). */
  event_hash: string;
  /** Previous event hash in the tenant chain; null for genesis. */
  prev_hash: string | null;
  /** Monotonic sequence number within the tenant chain. */
  sequence: number;
}

export interface AuditData {
  /** Human-readable activity, e.g. "user.update". */
  activity_name: string;
  /** Optional OCSF-inspired activity id. */
  activity_id?: number;
  /** OCSF-inspired category, e.g. "identity". */
  category_name?: string;
  /** OCSF-inspired class, e.g. "account_change". */
  class_name?: string;
  severity?: Severity;
  status: AuditStatus;
  status_code?: string;
  status_detail?: string;
  tenant_id: string;
  actor: Actor;
  target?: Target;
  changes?: FieldChange[];
  /** Free-form safe metadata (never for secrets). */
  metadata?: Record<string, unknown>;
  correlation_id?: string;
  request_id?: string;
  /** Paths that were redacted before persistence. */
  redacted_fields?: string[];
  /** Server-assigned integrity metadata (set at ingest/store time). */
  integrity?: IntegrityMeta;
}

export interface AuditEvent {
  /** CloudEvents spec version. Always "1.0". */
  specversion: "1.0";
  /** Unique event id (UUID). */
  id: string;
  /** Emitter identity URI, e.g. "urn:service:billing-api". */
  source: string;
  /** Event type reverse-DNS, e.g. "com.acme.user.updated". */
  type: string;
  /** ISO-8601 timestamp. */
  time: string;
  datacontenttype: "application/json";
  /** Optional CloudEvents subject (often target id). */
  subject?: string;
  data: AuditData;
}

/** Client-submitted payload before server normalization. */
export type AuditEventInput = Omit<
  AuditEvent,
  "specversion" | "datacontenttype" | "id" | "time"
> & {
  id?: string;
  time?: string;
  data: Omit<AuditData, "integrity" | "redacted_fields"> & {
    redacted_fields?: string[];
  };
};

export interface AuditQuery {
  tenant_id: string;
  from?: string;
  to?: string;
  actor_id?: string;
  target_id?: string;
  activity_name?: string;
  type?: string;
  status?: AuditStatus;
  correlation_id?: string;
  q?: string;
  limit?: number;
  offset?: number;
}
