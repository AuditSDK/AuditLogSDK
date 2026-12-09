import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { MongoClient, type Db, type Collection } from "mongodb";
import { config } from "../config";
import {
  hashApiKey,
  hashPassword,
  mintApiKeySecret,
  newId,
  slugify,
} from "./crypto";
import type {
  AdminDoc,
  ApiKeyDoc,
  ApiKeyScope,
  CreatedApiKey,
  ProjectDoc,
  PublicApiKey,
  SetupStateDoc,
} from "./platform.types";

@Injectable()
export class PlatformStore implements OnModuleDestroy {
  private client: MongoClient | null = null;
  private db: Db | null = null;

  private async database(): Promise<Db> {
    if (this.db) return this.db;
    this.client = new MongoClient(config.mongoUrl);
    await this.client.connect();
    this.db = this.client.db(config.mongoDb);
    await this.ensureIndexes();
    return this.db;
  }

  private async setupCol(): Promise<Collection<SetupStateDoc>> {
    return (await this.database()).collection("setup_state");
  }

  private async adminsCol(): Promise<Collection<AdminDoc>> {
    return (await this.database()).collection("admins");
  }

  private async projectsCol(): Promise<Collection<ProjectDoc>> {
    return (await this.database()).collection("projects");
  }

  private async keysCol(): Promise<Collection<ApiKeyDoc>> {
    return (await this.database()).collection("api_keys");
  }

  private async ensureIndexes(): Promise<void> {
    const admins = await this.adminsCol();
    const projects = await this.projectsCol();
    const keys = await this.keysCol();
    await admins.createIndex({ email: 1 }, { unique: true });
    await projects.createIndex({ slug: 1 }, { unique: true });
    await keys.createIndex({ keyHash: 1 }, { unique: true });
    await keys.createIndex({ projectId: 1, createdAt: -1 });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.close();
  }

  async isSetupComplete(): Promise<boolean> {
    const doc = await (await this.setupCol()).findOne({ _id: "singleton" });
    return Boolean(doc?.completed);
  }

  async countApiKeys(): Promise<number> {
    return (await this.keysCol()).countDocuments({
      $or: [{ revokedAt: null }, { revokedAt: { $exists: false } }],
    });
  }

  async findApiKeyBySecret(secret: string): Promise<{
    key: string;
    tenantId: string;
    name: string;
    scopes: ApiKeyScope[];
  } | null> {
    const keyHash = hashApiKey(secret);
    const doc = await (await this.keysCol()).findOne({
      keyHash,
      $or: [{ revokedAt: null }, { revokedAt: { $exists: false } }],
    });
    if (!doc) return null;
    return {
      key: secret,
      tenantId: doc.projectId,
      name: doc.name,
      scopes: doc.scopes,
    };
  }

  async findAdminByEmail(email: string): Promise<AdminDoc | null> {
    return (await this.adminsCol()).findOne({
      email: email.trim().toLowerCase(),
    });
  }

  async findAdminById(id: string): Promise<AdminDoc | null> {
    return (await this.adminsCol()).findOne({ _id: id });
  }

  async listProjects(): Promise<ProjectDoc[]> {
    return (await this.projectsCol())
      .find({})
      .sort({ createdAt: 1 })
      .toArray();
  }

  async findProject(id: string): Promise<ProjectDoc | null> {
    return (await this.projectsCol()).findOne({ _id: id });
  }

  async createProject(input: {
    name: string;
    slug?: string;
    description?: string;
    industry?: string;
    website?: string;
    createdByAdminId: string;
  }): Promise<ProjectDoc> {
    const projects = await this.projectsCol();
    let slug = slugify(input.slug ?? input.name);
    const existing = await projects.findOne({ slug });
    if (existing) {
      slug = `${slug}-${randomSuffix()}`;
    }
    const doc: ProjectDoc = {
      _id: newId("prj"),
      name: input.name.trim(),
      slug,
      createdAt: new Date(),
      createdByAdminId: input.createdByAdminId,
    };
    const description = input.description?.trim();
    const industry = input.industry?.trim();
    const website = input.website?.trim();
    if (description) doc.description = description;
    if (industry) doc.industry = industry;
    if (website) doc.website = website;
    await projects.insertOne(doc);
    return doc;
  }

  async listKeys(projectId: string): Promise<PublicApiKey[]> {
    const docs = await (await this.keysCol())
      .find({ projectId })
      .sort({ createdAt: -1 })
      .toArray();
    return docs.map(toPublicKey);
  }

  async createKey(input: {
    projectId: string;
    name: string;
    scopes: ApiKeyScope[];
    createdByAdminId: string;
    kind?: "live" | "ingest" | "query";
  }): Promise<CreatedApiKey> {
    const { secret, prefix } = mintApiKeySecret(input.kind ?? "live");
    const doc: ApiKeyDoc = {
      _id: newId("key"),
      projectId: input.projectId,
      name: input.name.trim(),
      keyHash: hashApiKey(secret),
      keyPrefix: prefix,
      scopes: input.scopes,
      createdAt: new Date(),
      createdByAdminId: input.createdByAdminId,
      revokedAt: null,
    };
    await (await this.keysCol()).insertOne(doc);
    return {
      id: doc._id,
      projectId: doc.projectId,
      name: doc.name,
      keyPrefix: doc.keyPrefix,
      scopes: doc.scopes,
      createdAt: doc.createdAt,
      secret,
    };
  }

  async revokeKey(
    projectId: string,
    keyId: string,
  ): Promise<PublicApiKey | null> {
    const keys = await this.keysCol();
    const result = await keys.findOneAndUpdate(
      { _id: keyId, projectId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { returnDocument: "after" },
    );
    return result ? toPublicKey(result) : null;
  }

  /**
   * Race-safe first-run setup. Returns null if already completed.
   */
  async completeSetup(input: {
    project: {
      name: string;
      slug?: string;
      description?: string;
      industry?: string;
      website?: string;
    };
    admin: { name: string; email: string; password: string };
  }): Promise<{
    admin: { id: string; email: string; name: string };
    project: ProjectDoc;
    keys: CreatedApiKey[];
  } | null> {
    const setup = await this.setupCol();
    try {
      await setup.insertOne({
        _id: "singleton",
        completed: false,
      });
    } catch {
      const existing = await setup.findOne({ _id: "singleton" });
      if (existing?.completed) return null;
      // Incomplete leftover — allow retry only if no admin yet
      const adminCount = await (await this.adminsCol()).countDocuments();
      if (adminCount > 0 || existing?.completed) return null;
    }

    const email = input.admin.email.trim().toLowerCase();
    const adminId = newId("adm");
    const passwordHash = await hashPassword(input.admin.password);
    const admin: AdminDoc = {
      _id: adminId,
      email,
      name: input.admin.name.trim(),
      passwordHash,
      createdAt: new Date(),
    };
    await (await this.adminsCol()).insertOne(admin);

    const project = await this.createProject({
      ...input.project,
      createdByAdminId: adminId,
    });

    const ingestKey = await this.createKey({
      projectId: project._id,
      name: "Starter ingest",
      scopes: ["ingest"],
      createdByAdminId: adminId,
      kind: "ingest",
    });
    const queryKey = await this.createKey({
      projectId: project._id,
      name: "Starter query",
      scopes: ["query", "verify"],
      createdByAdminId: adminId,
      kind: "query",
    });

    await setup.updateOne(
      { _id: "singleton" },
      { $set: { completed: true, completedAt: new Date() } },
    );

    return {
      admin: { id: admin._id, email: admin.email, name: admin.name },
      project,
      keys: [ingestKey, queryKey],
    };
  }
}

function toPublicKey(doc: ApiKeyDoc): PublicApiKey {
  return {
    id: doc._id,
    projectId: doc.projectId,
    name: doc.name,
    keyPrefix: doc.keyPrefix,
    scopes: doc.scopes,
    createdAt: doc.createdAt,
    revokedAt: doc.revokedAt ?? null,
  };
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}
