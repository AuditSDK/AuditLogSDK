import { MongoClient, type Collection, type Db, ObjectId } from "mongodb";
import type { AuditEvent } from "@auditsdk/schema";
import type {
  EventStreamConsumer,
  EventStreamPublisher,
  StreamMessage,
} from "./types";

interface OutboxDoc {
  _id: ObjectId;
  payload: AuditEvent;
  created_at: Date;
  claimed_by?: string;
  claimed_at?: Date;
}

/**
 * MongoDB outbox stream — useful when Redis is unavailable.
 * Same publisher/consumer contracts as Redis Streams.
 */
export class MongoOutboxPublisher implements EventStreamPublisher {
  private client: MongoClient;
  private col!: Collection<OutboxDoc>;
  private readonly dbName: string;
  private readonly collectionName: string;

  constructor(options: {
    url: string;
    dbName?: string;
    collection?: string;
  }) {
    this.client = new MongoClient(options.url);
    this.dbName = options.dbName ?? "auditlog";
    this.collectionName = options.collection ?? "audit_outbox";
  }

  async connect(): Promise<void> {
    await this.client.connect();
    const db: Db = this.client.db(this.dbName);
    this.col = db.collection(this.collectionName);
    await this.col.createIndex({ created_at: 1 });
  }

  async publish(event: AuditEvent): Promise<string> {
    const doc: OutboxDoc = {
      _id: new ObjectId(),
      payload: event,
      created_at: new Date(),
    };
    await this.col.insertOne(doc);
    return doc._id.toHexString();
  }

  async publishBatch(events: AuditEvent[]): Promise<string[]> {
    if (events.length === 0) return [];
    const docs: OutboxDoc[] = events.map((payload) => ({
      _id: new ObjectId(),
      payload,
      created_at: new Date(),
    }));
    await this.col.insertMany(docs);
    return docs.map((d) => d._id.toHexString());
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}

export class MongoOutboxConsumer implements EventStreamConsumer {
  private client: MongoClient;
  private col!: Collection<OutboxDoc>;
  private readonly dbName: string;
  private readonly collectionName: string;
  private readonly consumerName: string;
  private readonly pollMs: number;
  private running = false;

  constructor(options: {
    url: string;
    dbName?: string;
    collection?: string;
    consumerName?: string;
    pollMs?: number;
  }) {
    this.client = new MongoClient(options.url);
    this.dbName = options.dbName ?? "auditlog";
    this.collectionName = options.collection ?? "audit_outbox";
    this.consumerName =
      options.consumerName ?? `worker-${process.pid}-${Date.now()}`;
    this.pollMs = options.pollMs ?? 500;
  }

  async connect(): Promise<void> {
    await this.client.connect();
    const db = this.client.db(this.dbName);
    this.col = db.collection(this.collectionName);
  }

  async start(
    handler: (message: StreamMessage) => Promise<void>,
  ): Promise<void> {
    if (!this.col) await this.connect();
    this.running = true;

    while (this.running) {
      const doc = await this.col.findOneAndUpdate(
        {
          $or: [
            { claimed_by: { $exists: false } },
            {
              claimed_at: {
                $lt: new Date(Date.now() - 60_000),
              },
            },
          ],
        },
        {
          $set: {
            claimed_by: this.consumerName,
            claimed_at: new Date(),
          },
        },
        { sort: { created_at: 1 }, returnDocument: "after" },
      );

      if (!doc) {
        await sleep(this.pollMs);
        continue;
      }

      try {
        await handler({
          id: doc._id.toHexString(),
          event: doc.payload,
        });
        await this.col.deleteOne({ _id: doc._id });
      } catch (err) {
        console.error("Failed to process outbox message", doc._id, err);
        await this.col.updateOne(
          { _id: doc._id },
          { $unset: { claimed_by: "", claimed_at: "" } },
        );
        await sleep(this.pollMs);
      }
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.client.close();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
