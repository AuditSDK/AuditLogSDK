import type {
  AuditEvent,
  AuditQuery,
  ChainVerificationResult,
  IntegrityMeta,
} from "@auditsdk/schema";

export interface AuditFacets {
  activities: string[];
  types: string[];
  statuses: Array<"success" | "failure" | "unknown">;
}

export interface AuditStorage {
  append(event: AuditEvent): Promise<AuditEvent>;
  appendBatch(events: AuditEvent[]): Promise<AuditEvent[]>;
  find(query: AuditQuery): Promise<{ items: AuditEvent[]; total: number }>;
  getById(tenantId: string, id: string): Promise<AuditEvent | null>;
  getFacets(tenantId: string): Promise<AuditFacets>;
  getLatestIntegrity(tenantId: string): Promise<IntegrityMeta | null>;
  verifyChain(
    tenantId: string,
    options?: { fromSequence?: number; limit?: number },
  ): Promise<ChainVerificationResult>;
  ensureIndexes(): Promise<void>;
  close(): Promise<void>;
}
