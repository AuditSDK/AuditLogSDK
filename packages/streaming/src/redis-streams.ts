import Redis from "ioredis";
import type { AuditEvent } from "@auditsdk/schema";
import type {
  EventStreamConsumer,
  EventStreamPublisher,
  StreamMessage,
} from "./types";

const DEFAULT_STREAM = "audit:events";
const DEFAULT_GROUP = "audit-workers";

export interface RedisStreamOptions {
  url: string;
  stream?: string;
  group?: string;
  consumerName?: string;
  blockMs?: number;
  count?: number;
}

export class RedisStreamPublisher implements EventStreamPublisher {
  private readonly redis: Redis;
  private readonly stream: string;

  constructor(options: RedisStreamOptions) {
    this.redis = new Redis(options.url, { maxRetriesPerRequest: null });
    this.stream = options.stream ?? DEFAULT_STREAM;
  }

  async publish(event: AuditEvent): Promise<string> {
    const id = await this.redis.xadd(
      this.stream,
      "*",
      "payload",
      JSON.stringify(event),
    );
    if (!id) throw new Error("Redis XADD returned null");
    return id;
  }

  async publishBatch(events: AuditEvent[]): Promise<string[]> {
    if (events.length === 0) return [];
    const pipeline = this.redis.pipeline();
    for (const event of events) {
      pipeline.xadd(this.stream, "*", "payload", JSON.stringify(event));
    }
    const results = await pipeline.exec();
    return (results ?? []).map(([, id]) => String(id));
  }

  async close(): Promise<void> {
    await this.redis.quit();
  }
}

export class RedisStreamConsumer implements EventStreamConsumer {
  private readonly redis: Redis;
  private readonly stream: string;
  private readonly group: string;
  private readonly consumerName: string;
  private readonly blockMs: number;
  private readonly count: number;
  private running = false;

  constructor(options: RedisStreamOptions) {
    this.redis = new Redis(options.url, { maxRetriesPerRequest: null });
    this.stream = options.stream ?? DEFAULT_STREAM;
    this.group = options.group ?? DEFAULT_GROUP;
    this.consumerName =
      options.consumerName ?? `worker-${process.pid}-${Date.now()}`;
    this.blockMs = options.blockMs ?? 5000;
    this.count = options.count ?? 10;
  }

  async ensureGroup(): Promise<void> {
    try {
      await this.redis.xgroup(
        "CREATE",
        this.stream,
        this.group,
        "0",
        "MKSTREAM",
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes("BUSYGROUP")) throw err;
    }
  }

  async start(
    handler: (message: StreamMessage) => Promise<void>,
  ): Promise<void> {
    await this.ensureGroup();
    this.running = true;

    while (this.running) {
      const results = (await this.redis.xreadgroup(
        "GROUP",
        this.group,
        this.consumerName,
        "COUNT",
        this.count,
        "BLOCK",
        this.blockMs,
        "STREAMS",
        this.stream,
        ">",
      )) as [string, [string, string[]][]][] | null;

      if (!results) continue;

      for (const [, messages] of results) {
        for (const [id, fields] of messages) {
          const payloadIdx = fields.findIndex((f) => f === "payload");
          const raw = payloadIdx >= 0 ? fields[payloadIdx + 1] : undefined;
          if (!raw) {
            await this.redis.xack(this.stream, this.group, id);
            continue;
          }
          const event = JSON.parse(raw) as AuditEvent;
          try {
            await handler({ id, event });
            await this.redis.xack(this.stream, this.group, id);
          } catch (err) {
            // Leave pending for retry / DLQ handling later.
            console.error("Failed to process stream message", id, err);
          }
        }
      }
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.redis.quit();
  }
}
