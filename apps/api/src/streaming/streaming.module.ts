import { Global, Module } from "@nestjs/common";
import {
  MongoOutboxPublisher,
  RedisStreamPublisher,
  type EventStreamPublisher,
} from "@auditlog/streaming";
import { config } from "../config";

export const STREAM_PUBLISHER = "STREAM_PUBLISHER";

async function createPublisher(): Promise<EventStreamPublisher> {
  if (config.streamDriver === "mongo") {
    const publisher = new MongoOutboxPublisher({
      url: config.mongoUrl,
      dbName: config.mongoDb,
    });
    await publisher.connect();
    return publisher;
  }
  return new RedisStreamPublisher({ url: config.redisUrl });
}

@Global()
@Module({
  providers: [
    {
      provide: STREAM_PUBLISHER,
      useFactory: createPublisher,
    },
  ],
  exports: [STREAM_PUBLISHER],
})
export class StreamingModule {}
