import { validateAuditEvent } from "@auditlog/schema";
import {
  MongoOutboxConsumer,
  RedisStreamConsumer,
  type EventStreamConsumer,
} from "@auditlog/streaming";
import { MongoAuditStorage } from "@auditlog/storage";

async function createConsumer(): Promise<EventStreamConsumer> {
  const driver = process.env.STREAM_DRIVER ?? "redis";
  const mongoUrl = process.env.MONGO_URL ?? "mongodb://localhost:27017";
  const mongoDb = process.env.MONGO_DB ?? "auditlog";
  const consumerName = process.env.WORKER_NAME ?? `worker-${process.pid}`;

  if (driver === "mongo") {
    const consumer = new MongoOutboxConsumer({
      url: mongoUrl,
      dbName: mongoDb,
      consumerName,
    });
    await consumer.connect();
    return consumer;
  }

  return new RedisStreamConsumer({
    url: process.env.REDIS_URL ?? "redis://localhost:6379",
    consumerName,
  });
}

async function main() {
  const mongoUrl = process.env.MONGO_URL ?? "mongodb://localhost:27017";
  const mongoDb = process.env.MONGO_DB ?? "auditlog";

  const storage = new MongoAuditStorage(mongoUrl, mongoDb);
  await storage.connect();
  await storage.ensureIndexes();

  const consumer = await createConsumer();
  console.log(
    `Audit worker started (STREAM_DRIVER=${process.env.STREAM_DRIVER ?? "redis"})`,
  );

  const shutdown = async () => {
    console.log("Shutting down worker...");
    await consumer.stop();
    await storage.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  await consumer.start(async ({ id, event }) => {
    const validated = validateAuditEvent(event);
    const existing = await storage.getById(
      validated.data.tenant_id,
      validated.id,
    );
    if (existing) {
      console.log(`skip duplicate ${validated.id} (msg ${id})`);
      return;
    }
    const stored = await storage.append(validated);
    console.log(
      `stored ${stored.id} seq=${stored.data.integrity?.sequence} tenant=${stored.data.tenant_id}`,
    );
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
