import type { AuditEvent } from "@auditlog/schema";

export interface StreamMessage {
  id: string;
  event: AuditEvent;
}

export interface EventStreamPublisher {
  publish(event: AuditEvent): Promise<string>;
  publishBatch(events: AuditEvent[]): Promise<string[]>;
  close(): Promise<void>;
}

export interface EventStreamConsumer {
  /**
   * Start consuming. Handler must be idempotent; ack happens after success.
   */
  start(
    handler: (message: StreamMessage) => Promise<void>,
  ): Promise<void>;
  stop(): Promise<void>;
}
