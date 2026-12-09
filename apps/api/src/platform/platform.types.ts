export type ApiKeyScope = "ingest" | "query" | "verify";

export interface SetupStateDoc {
  _id: "singleton";
  completed: boolean;
  completedAt?: Date;
}

export interface AdminDoc {
  _id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
}

export interface ProjectDoc {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  industry?: string;
  website?: string;
  createdAt: Date;
  createdByAdminId: string;
}

export interface ApiKeyDoc {
  _id: string;
  projectId: string;
  name: string;
  keyHash: string;
  keyPrefix: string;
  scopes: ApiKeyScope[];
  createdAt: Date;
  createdByAdminId: string;
  revokedAt?: Date | null;
}

export interface CreatedApiKey {
  id: string;
  projectId: string;
  name: string;
  keyPrefix: string;
  scopes: ApiKeyScope[];
  createdAt: Date;
  /** Plaintext secret — only returned once at creation. */
  secret: string;
}

export interface PublicApiKey {
  id: string;
  projectId: string;
  name: string;
  keyPrefix: string;
  scopes: ApiKeyScope[];
  createdAt: Date;
  revokedAt?: Date | null;
}
