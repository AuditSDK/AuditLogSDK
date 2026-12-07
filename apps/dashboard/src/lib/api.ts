import type { AuditEvent } from "@auditsdk/schema";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const API_KEY = process.env.NEXT_PUBLIC_API_KEY ?? "dev-admin-key";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${API_KEY}`,
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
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
