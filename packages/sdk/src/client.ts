import {
  normalizeAuditEvent,
  type AuditEvent,
  type AuditEventInput,
} from "@auditsdk/schema";

export interface AuditClientOptions {
  /** Base URL of the ingest API, e.g. http://localhost:3001 */
  endpoint: string;
  /** API key for authentication (sent as Authorization: Bearer). */
  apiKey: string;
  /** Default CloudEvents source for emit() calls. */
  source: string;
  /** Default tenant_id applied when omitted from event data. */
  tenantId: string;
  /** Max buffered events before auto-flush. Default 20. */
  batchSize?: number;
  /** Auto-flush interval in ms. Default 2000. 0 disables. */
  flushIntervalMs?: number;
  /** Extra keys to redact beyond schema defaults. */
  extraRedactKeys?: string[];
  /** Custom fetch implementation (tests). */
  fetch?: typeof fetch;
}

export interface EmitOptions {
  flush?: boolean;
}

export class AuditClient {
  private readonly endpoint: string;
  private readonly apiKey: string;
  private readonly source: string;
  private readonly tenantId: string;
  private readonly batchSize: number;
  private readonly extraRedactKeys?: string[];
  private readonly fetchImpl: typeof fetch;
  private buffer: AuditEvent[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private flushing: Promise<void> | null = null;

  constructor(options: AuditClientOptions) {
    this.endpoint = options.endpoint.replace(/\/$/, "");
    this.apiKey = options.apiKey;
    this.source = options.source;
    this.tenantId = options.tenantId;
    this.batchSize = options.batchSize ?? 20;
    this.extraRedactKeys = options.extraRedactKeys;
    this.fetchImpl = options.fetch ?? fetch;

    const interval = options.flushIntervalMs ?? 2000;
    if (interval > 0) {
      this.timer = setInterval(() => {
        void this.flush().catch(() => undefined);
      }, interval);
      if (typeof this.timer === "object" && "unref" in this.timer) {
        this.timer.unref();
      }
    }
  }

  /**
   * Normalize and buffer an audit event. Flushes when batch size reached
   * or when options.flush is true.
   */
  async emit(
    partial: Omit<AuditEventInput, "source"> & { source?: string },
    options: EmitOptions = {},
  ): Promise<AuditEvent> {
    const input: AuditEventInput = {
      ...partial,
      source: partial.source ?? this.source,
      data: {
        ...partial.data,
        tenant_id: partial.data.tenant_id ?? this.tenantId,
      },
    };

    const event = normalizeAuditEvent(input, {
      extraRedactKeys: this.extraRedactKeys,
    });
    this.buffer.push(event);

    if (options.flush || this.buffer.length >= this.batchSize) {
      await this.flush();
    }

    return event;
  }

  /** Convenience helper for successful activity events. */
  async success(
    activity_name: string,
    rest: Omit<AuditEventInput["data"], "activity_name" | "status" | "tenant_id"> & {
      tenant_id?: string;
      type?: string;
      subject?: string;
    },
  ): Promise<AuditEvent> {
    const { type, subject, tenant_id, ...data } = rest;
    return this.emit({
      type: type ?? `audit.${activity_name}`,
      subject,
      data: {
        ...data,
        activity_name,
        status: "success",
        tenant_id: tenant_id ?? this.tenantId,
      },
    });
  }

  /** Convenience helper for failed activity events. */
  async failure(
    activity_name: string,
    rest: Omit<AuditEventInput["data"], "activity_name" | "status" | "tenant_id"> & {
      tenant_id?: string;
      type?: string;
      subject?: string;
      status_detail?: string;
    },
  ): Promise<AuditEvent> {
    const { type, subject, tenant_id, ...data } = rest;
    return this.emit({
      type: type ?? `audit.${activity_name}`,
      subject,
      data: {
        ...data,
        activity_name,
        status: "failure",
        tenant_id: tenant_id ?? this.tenantId,
      },
    });
  }

  async flush(): Promise<void> {
    if (this.flushing) {
      await this.flushing;
      return;
    }
    if (this.buffer.length === 0) return;

    const batch = this.buffer.splice(0, this.buffer.length);
    this.flushing = this.send(batch).finally(() => {
      this.flushing = null;
    });
    await this.flushing;
  }

  async close(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.flush();
  }

  private async send(events: AuditEvent[]): Promise<void> {
    const res = await this.fetchImpl(`${this.endpoint}/v1/events`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ events }),
    });

    if (!res.ok) {
      // Re-queue on failure so callers can retry via flush.
      this.buffer.unshift(...events);
      const body = await res.text().catch(() => "");
      throw new Error(
        `Audit ingest failed (${res.status}): ${body || res.statusText}`,
      );
    }
  }
}
