import { createHash, randomBytes } from "node:crypto";
import * as bcrypt from "bcrypt";
import type { ApiKeyScope } from "./platform.types";

const BCRYPT_ROUNDS = 12;

export function getApiKeyPepper(): string {
  return process.env.API_KEY_PEPPER ?? "dev-api-key-pepper-change-me";
}

export function hashApiKey(secret: string): string {
  return createHash("sha256")
    .update(`${getApiKeyPepper()}:${secret}`)
    .digest("hex");
}

export function mintApiKeySecret(
  kind: "live" | "ingest" | "query" = "live",
): { secret: string; prefix: string } {
  const prefix = `ask_${kind}_`;
  const secret = `${prefix}${randomBytes(24).toString("base64url")}`;
  return { secret, prefix: secret.slice(0, 16) };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("hex")}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "project";
}

export function normalizeScopes(scopes: string[]): ApiKeyScope[] {
  const allowed: ApiKeyScope[] = ["ingest", "query", "verify"];
  return scopes.filter((s): s is ApiKeyScope =>
    (allowed as string[]).includes(s),
  );
}
