import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { StreamingModule } from "./streaming/streaming.module";
import { StorageModule } from "./storage/storage.module";
import { PlatformModule } from "./platform/platform.module";
import { AdminModule } from "./admin/admin.module";
import { AuthModule } from "./auth/auth.module";
import { EventsModule } from "./events/events.module";
import { QueryModule } from "./query/query.module";

@Module({
  imports: [
    StreamingModule,
    StorageModule,
    PlatformModule,
    AuthModule,
    AdminModule,
    EventsModule,
    QueryModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

