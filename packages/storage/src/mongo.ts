import { MongoClient, type Collection, type Db, type Document } from "mongodb";
import {
  attachIntegrity,
  verifyEventHash,
  verifyHashChain,
  type AuditEvent,
  type AuditQuery,
  type ChainVerificationResult,
  type IntegrityMeta,
} from "@auditsdk/schema";
import type { AuditStorage } from "./types";

const COLLECTION = "audit_events";
const CHAIN_COLLECTION = "audit_chain_heads";

interface ChainHeadDoc {
  _id: string;
  integrity: IntegrityMeta;
  version: number;
  updated_at: Date;
}

export class MongoAuditStorage implements AuditStorage {
  private client: MongoClient;
  private db: Db;
  private events: Collection<Document>;
  private chainHeads: Collection<ChainHeadDoc>;

  constructor(uri: string, dbName = "auditlog") {
    this.client = new MongoClient(uri);
    this.db = this.client.db(dbName);
    this.events = this.db.collection(COLLECTION);
    this.chainHeads = this.db.collection(CHAIN_COLLECTION);
  }

  async connect(): Promise<void> {
    await this.client.connect();
  }

  async ensureIndexes(): Promise<void> {
    await this.events.createIndexes([
      { key: { "data.tenant_id": 1, time: -1 }, name: "tenant_time" },
      {
        key: { "data.tenant_id": 1, "data.integrity.sequence": 1 },
        name: "tenant_sequence",
        unique: true,
      },
      {
        key: { "data.tenant_id": 1, id: 1 },
        name: "tenant_event_id",
        unique: true,
      },
      { key: { "data.tenant_id": 1, "data.actor.id": 1 }, name: "tenant_actor" },
      {
        key: { "data.tenant_id": 1, "data.target.id": 1 },
        name: "tenant_target",
      },
      {
        key: { "data.tenant_id": 1, "data.correlation_id": 1 },
        name: "tenant_correlation",
      },
      { key: { "data.tenant_id": 1, type: 1 }, name: "tenant_type" },
    ]);
  }

  async getLatestIntegrity(tenantId: string): Promise<IntegrityMeta | null> {
    const head = await this.chainHeads.findOne({ _id: tenantId });
    return head?.integrity ?? null;
  }

  async append(event: AuditEvent): Promise<AuditEvent> {
    const [stored] = await this.appendBatch([event]);
    return stored!;
  }

  /**
   * Append-only write with optimistic locking on the per-tenant chain head.
   * Works on standalone MongoDB (no replica-set transactions required).
   */
  async appendBatch(events: AuditEvent[]): Promise<AuditEvent[]> {
    if (events.length === 0) return [];

    const byTenant = new Map<string, AuditEvent[]>();
    for (const event of events) {
      const tid = event.data.tenant_id;
      const list = byTenant.get(tid) ?? [];
      list.push(event);
      byTenant.set(tid, list);
    }

    const stored: AuditEvent[] = [];

    for (const [tenantId, tenantEvents] of byTenant) {
      const sealed = await this.appendTenantBatch(tenantId, tenantEvents);
      stored.push(...sealed);
    }

    return stored;
  }

  private async appendTenantBatch(
    tenantId: string,
    tenantEvents: AuditEvent[],
    attempt = 0,
  ): Promise<AuditEvent[]> {
    if (attempt > 8) {
      throw new Error(`Failed to append audit chain for tenant ${tenantId}`);
    }

    const head = await this.chainHeads.findOne({ _id: tenantId });
    let prev: IntegrityMeta | null = head?.integrity ?? null;
    const expectedVersion = head?.version ?? 0;

    const sealed: AuditEvent[] = [];
    for (const event of tenantEvents) {
      const clean: AuditEvent = {
        ...event,
        data: { ...event.data },
      };
      delete clean.data.integrity;
      const withIntegrity = attachIntegrity(clean, prev);
      sealed.push(withIntegrity);
      prev = withIntegrity.data.integrity!;
    }

    try {
      await this.events.insertMany(
        sealed.map((e) => ({ ...e, _stored_at: new Date() })),
        { ordered: true },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("duplicate key") && tenantEvents.length === 1) {
        const existing = await this.getById(tenantId, tenantEvents[0]!.id);
        if (existing) return [existing];
      }
      throw err;
    }

    if (head == null) {
      try {
        await this.chainHeads.insertOne({
          _id: tenantId,
          integrity: prev!,
          version: 1,
          updated_at: new Date(),
        });
        return sealed;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (!message.includes("duplicate key")) throw err;
        await this.events.deleteMany({
          "data.tenant_id": tenantId,
          id: { $in: sealed.map((e) => e.id) },
        });
        return this.appendTenantBatch(tenantId, tenantEvents, attempt + 1);
      }
    }

    const update = await this.chainHeads.updateOne(
      { _id: tenantId, version: expectedVersion },
      {
        $set: {
          integrity: prev!,
          updated_at: new Date(),
        },
        $inc: { version: 1 },
      },
    );

    if (update.matchedCount === 0) {
      await this.events.deleteMany({
        "data.tenant_id": tenantId,
        id: { $in: sealed.map((e) => e.id) },
      });
      return this.appendTenantBatch(tenantId, tenantEvents, attempt + 1);
    }

    return sealed;
  }

  async find(
    query: AuditQuery,
  ): Promise<{ items: AuditEvent[]; total: number }> {
    const filter: Document = { "data.tenant_id": query.tenant_id };

    if (query.from || query.to) {
      filter.time = {};
      if (query.from) (filter.time as Document).$gte = query.from;
      if (query.to) (filter.time as Document).$lte = query.to;
    }
    if (query.actor_id) filter["data.actor.id"] = query.actor_id;
    if (query.target_id) filter["data.target.id"] = query.target_id;
    if (query.activity_name) filter["data.activity_name"] = query.activity_name;
    if (query.type) filter.type = query.type;
    if (query.status) filter["data.status"] = query.status;
    if (query.correlation_id) {
      filter["data.correlation_id"] = query.correlation_id;
    }
    if (query.q) {
      filter.$or = [
        { type: { $regex: query.q, $options: "i" } },
        { "data.activity_name": { $regex: query.q, $options: "i" } },
        { "data.actor.id": { $regex: query.q, $options: "i" } },
        { "data.target.id": { $regex: query.q, $options: "i" } },
        { "data.actor.name": { $regex: query.q, $options: "i" } },
        { "data.target.name": { $regex: query.q, $options: "i" } },
      ];
    }

    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;

    const [total, docs] = await Promise.all([
      this.events.countDocuments(filter),
      this.events
        .find(filter, { projection: { _id: 0, _stored_at: 0 } })
        .sort({ time: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
    ]);

    return { items: docs as unknown as AuditEvent[], total };
  }

  async getById(tenantId: string, id: string): Promise<AuditEvent | null> {
    const doc = await this.events.findOne(
      { "data.tenant_id": tenantId, id },
      { projection: { _id: 0, _stored_at: 0 } },
    );
    return (doc as unknown as AuditEvent) ?? null;
  }

  async getFacets(tenantId: string) {
    const filter = { "data.tenant_id": tenantId };
    const [activities, types, statuses] = await Promise.all([
      this.events.distinct("data.activity_name", filter),
      this.events.distinct("type", filter),
      this.events.distinct("data.status", filter),
    ]);

    return {
      activities: (activities as string[]).filter(Boolean).sort(),
      types: (types as string[]).filter(Boolean).sort(),
      statuses: (statuses as Array<"success" | "failure" | "unknown">)
        .filter(Boolean)
        .sort(),
    };
  }

  async verifyChain(
    tenantId: string,
    options: { fromSequence?: number; limit?: number } = {},
  ): Promise<ChainVerificationResult> {
    const fromSequence = options.fromSequence ?? 0;
    const limit = options.limit ?? 10_000;

    const docs = await this.events
      .find(
        {
          "data.tenant_id": tenantId,
          "data.integrity.sequence": { $gte: fromSequence },
        },
        { projection: { _id: 0, _stored_at: 0 } },
      )
      .sort({ "data.integrity.sequence": 1 })
      .limit(limit)
      .toArray();

    const events = docs as unknown as AuditEvent[];

    if (fromSequence === 0) {
      return verifyHashChain(events);
    }

    let expectedPrev: string | null = null;
    const prior = await this.events.findOne(
      {
        "data.tenant_id": tenantId,
        "data.integrity.sequence": fromSequence - 1,
      },
      { projection: { "data.integrity.event_hash": 1 } },
    );
    if (prior) {
      expectedPrev = (prior as unknown as AuditEvent).data.integrity!.event_hash;
    }

    return verifyOrderedSlice(events, expectedPrev);
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}

function verifyOrderedSlice(
  events: AuditEvent[],
  expectedPrevHash: string | null,
): ChainVerificationResult {
  let prevHash: string | null = expectedPrevHash;
  let checked = 0;

  for (const event of events) {
    const integrity = event.data.integrity;
    if (!integrity) {
      return {
        valid: false,
        checked,
        broken_at: event.id,
        reason: "missing_integrity",
      };
    }
    if (!verifyEventHash(event)) {
      return {
        valid: false,
        checked,
        broken_at: event.id,
        reason: "hash_mismatch",
      };
    }
    if (integrity.prev_hash !== prevHash) {
      return {
        valid: false,
        checked,
        broken_at: event.id,
        reason: "chain_break",
      };
    }
    prevHash = integrity.event_hash;
    checked += 1;
  }

  return { valid: true, checked };
}
