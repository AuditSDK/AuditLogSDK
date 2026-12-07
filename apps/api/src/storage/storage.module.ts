import { Global, Module, OnModuleInit, Inject } from "@nestjs/common";
import { MongoAuditStorage } from "@auditlog/storage";
import { config } from "../config";

export const AUDIT_STORAGE = "AUDIT_STORAGE";

@Global()
@Module({
  providers: [
    {
      provide: AUDIT_STORAGE,
      useFactory: async () => {
        const storage = new MongoAuditStorage(config.mongoUrl, config.mongoDb);
        await storage.connect();
        await storage.ensureIndexes();
        return storage;
      },
    },
  ],
  exports: [AUDIT_STORAGE],
})
export class StorageModule implements OnModuleInit {
  constructor(@Inject(AUDIT_STORAGE) private readonly storage: MongoAuditStorage) {}

  async onModuleInit() {
    // Indexes already ensured in factory; keep hook for future migrations.
    void this.storage;
  }
}
