import type { AuditEvent } from "@auditsdk/schema";

const BROWSER_BASE = "";
const SERVER_BASE =
  process.env.API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3001";

function apiBase(): string {
  return typeof window === "undefined" ? SERVER_BASE : BROWSER_BASE;
}

async function sessionHeaders(): Promise<Record<string, string>> {
  if (typeof window !== "undefined") {
    const projectId = window.localStorage.getItem("audit_project_id") ?? "";
    return projectId ? { "x-project-id": projectId } : {};
  }

  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    const session = jar.get("audit_session")?.value;
    const projectId = jar.get("audit_project_id")?.value;
    const headers: Record<string, string> = {};
    if (session) headers.cookie = `audit_session=${session}`;
    if (projectId) headers["x-project-id"] = projectId;
    return headers;
  } catch {
    return {};
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const authHeaders = await sessionHeaders();
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...authHeaders,
      ...(init?.headers ?? {}),
    },
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface SearchResult {
  items: AuditEvent[];
  total: number;
}

export interface Facets {
  activities: string[];
  types: string[];
  statuses: Array<"success" | "failure" | "unknown">;
}

export interface SetupStatus {
  completed: boolean;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description?: string;
  industry?: string;
  website?: string;
  createdAt: string;
}

export interface ApiKeyPublic {
  id: string;
  projectId: string;
  name: string;
  keyPrefix: string;
  scopes: Array<"ingest" | "query" | "verify">;
  createdAt: string;
  revokedAt?: string | null;
}

export interface CreatedApiKey extends ApiKeyPublic {
  secret: string;
}

export function getSetupStatus(): Promise<SetupStatus> {
  return api("/v1/admin/setup/status");
}

export function completeSetup(body: {
  project: {
    name: string;
    slug?: string;
    description?: string;
    industry?: string;
    website?: string;
  };
  admin: { name: string; email: string; password: string };
}): Promise<{
  admin: AdminUser;
  project: Project;
  keys: CreatedApiKey[];
}> {
  return api("/v1/admin/setup", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function login(
  email: string,
  password: string,
): Promise<AdminUser> {
  return api("/v1/admin/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logout(): Promise<{ ok: boolean }> {
  return api("/v1/admin/logout", { method: "POST" });
}

export function getMe(): Promise<AdminUser> {
  return api("/v1/admin/me");
}

export function listProjects(): Promise<{ items: Project[] }> {
  return api("/v1/admin/projects");
}

export function createProject(body: {
  name: string;
  slug?: string;
  description?: string;
  industry?: string;
  website?: string;
}): Promise<Project> {
  return api("/v1/admin/projects", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listKeys(
  projectId: string,
): Promise<{ items: ApiKeyPublic[] }> {
  return api(`/v1/admin/projects/${projectId}/keys`);
}

export function createKey(
  projectId: string,
  body: {
    name: string;
    scopes: Array<"ingest" | "query" | "verify">;
  },
): Promise<CreatedApiKey> {
  return api(`/v1/admin/projects/${projectId}/keys`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function revokeKey(
  projectId: string,
  keyId: string,
): Promise<ApiKeyPublic> {
  return api(`/v1/admin/projects/${projectId}/keys/${keyId}/revoke`, {
    method: "POST",
  });
}

export function searchEvents(
  params: Record<string, string | undefined>,
): Promise<SearchResult> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) qs.set(k, v);
  }
  return api(`/v1/events?${qs.toString()}`);
}

export function getFacets(): Promise<Facets> {
  return api("/v1/meta/facets");
}

export function getEvent(id: string): Promise<AuditEvent> {
  return api(`/v1/events/${id}`);
}

export function verifyIntegrity(): Promise<{
  valid: boolean;
  checked: number;
  broken_at?: string;
  reason?: string;
}> {
  return api("/v1/integrity/verify");
}

export function rememberProjectId(projectId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("audit_project_id", projectId);
  document.cookie = `audit_project_id=${encodeURIComponent(projectId)}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

export function readRememberedProjectId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("audit_project_id");
}
