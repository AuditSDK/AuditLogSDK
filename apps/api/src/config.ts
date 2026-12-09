export interface ApiKeyRecord {
  key: string;
  tenantId: string;
  name: string;
  scopes: Array<"ingest" | "query" | "verify">;
}

function parseApiKeys(raw: string | undefined): ApiKeyRecord[] {
  if (!raw) {
    return [
      {
        key: "dev-ingest-key",
        tenantId: "demo",
        name: "dev-ingest",
        scopes: ["ingest"],
      },
      {
        key: "dev-query-key",
        tenantId: "demo",
        name: "dev-query",
        scopes: ["query", "verify"],
      },
      {
        key: "dev-admin-key",
        tenantId: "demo",
        name: "dev-admin",
        scopes: ["ingest", "query", "verify"],
      },
    ];
  }

  return raw.split(",").map((entry) => {
    const [key, tenantId, scopes, name] = entry.split(":");
    return {
      key: key!,
      tenantId: tenantId!,
      name: name ?? key!,
      scopes: (scopes ?? "ingest").split("|") as ApiKeyRecord["scopes"],
    };
  });
}

export const config = {
  redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
  mongoUrl: process.env.MONGO_URL ?? "mongodb://localhost:27017",
  mongoDb: process.env.MONGO_DB ?? "auditlog",
  /** redis (default) or mongo outbox when Redis is unavailable */
  streamDriver: (process.env.STREAM_DRIVER ?? "redis") as "redis" | "mongo",
  /**
   * Bootstrap API keys from env. Used only when the `api_keys` collection
   * is empty (dev convenience). After the setup wizard mints DB keys,
   * those become the source of truth.
   */
  apiKeys: parseApiKeys(process.env.AUDIT_API_KEYS),
  apiKeyPepper: process.env.API_KEY_PEPPER ?? "dev-api-key-pepper-change-me",
  adminSessionSecret:
    process.env.ADMIN_SESSION_SECRET ?? "dev-admin-session-secret-change-me",
};
