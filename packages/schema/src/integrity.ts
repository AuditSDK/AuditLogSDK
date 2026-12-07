import { createHash } from "node:crypto";
import type { AuditEvent, IntegrityMeta } from "./types";

/**
 * Produce a stable canonical JSON string for hashing.
 * Keys are sorted recursively; integrity / null / undefined are excluded.
 */
export function canonicalizeForHash(event: AuditEvent): string {
  const clone = structuredClone(event);
  if (clone.data.integrity) {
    delete clone.data.integrity;
  }
  return stableStringify(clone);
}

function stableStringify(value: unknown): string {
  if (value === undefined) {
    return "null";
  }
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined && obj[k] !== null)
    .sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function computeEventHash(event: AuditEvent): string {
  return sha256Hex(canonicalizeForHash(event));
}

export function attachIntegrity(
  event: AuditEvent,
  prev: IntegrityMeta | null,
): AuditEvent {
  const sequence = prev ? prev.sequence + 1 : 0;
  const prev_hash = prev ? prev.event_hash : null;
  const withoutIntegrity: AuditEvent = {
    ...event,
    data: { ...event.data },
  };
  delete withoutIntegrity.data.integrity;
  const event_hash = computeEventHash(withoutIntegrity);
  return {
    ...withoutIntegrity,
    data: {
      ...withoutIntegrity.data,
      integrity: { event_hash, prev_hash, sequence },
    },
  };
}

export function verifyEventHash(event: AuditEvent): boolean {
  if (!event.data.integrity?.event_hash) return false;
  const expected = computeEventHash(event);
  return expected === event.data.integrity.event_hash;
}

export interface ChainVerificationResult {
  valid: boolean;
  checked: number;
  broken_at?: string;
  reason?: string;
}

/**
 * Verify hash chain continuity for an ordered list of events (ascending sequence).
 */
export function verifyHashChain(
  events: AuditEvent[],
): ChainVerificationResult {
  if (events.length === 0) {
    return { valid: true, checked: 0 };
  }

  let prevHash: string | null = null;
  let prevSeq = -1;

  for (const event of events) {
    const integrity = event.data.integrity;
    if (!integrity) {
      return {
        valid: false,
        checked: prevSeq + 1,
        broken_at: event.id,
        reason: "missing_integrity",
      };
    }
    if (!verifyEventHash(event)) {
      return {
        valid: false,
        checked: integrity.sequence,
        broken_at: event.id,
        reason: "hash_mismatch",
      };
    }
    if (integrity.prev_hash !== prevHash) {
      return {
        valid: false,
        checked: integrity.sequence,
        broken_at: event.id,
        reason: "chain_break",
      };
    }
    if (integrity.sequence !== prevSeq + 1) {
      return {
        valid: false,
        checked: integrity.sequence,
        broken_at: event.id,
        reason: "sequence_gap",
      };
    }
    prevHash = integrity.event_hash;
    prevSeq = integrity.sequence;
  }

  return { valid: true, checked: events.length };
}
