import { Module } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { HealthController } from "./health.controller";
import { StreamingModule } from "./streaming/streaming.module";
import { StorageModule } from "./storage/storage.module";
import { EventsModule } from "./events/events.module";
import { QueryModule } from "./query/query.module";
import { ApiKeyGuard } from "./auth/auth.guard";

@Module({
  imports: [StreamingModule, StorageModule, EventsModule, QueryModule],
  controllers: [HealthController],
  providers: [Reflector, ApiKeyGuard],
})
export class AppModule {}
