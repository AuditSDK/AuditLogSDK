const DEFAULT_SENSITIVE_KEYS = [
  "password",
  "passwd",
  "secret",
  "token",
  "access_token",
  "refresh_token",
  "api_key",
  "apikey",
  "authorization",
  "credit_card",
  "ssn",
  "private_key",
];

const REDACTED = "[REDACTED]";

function isSensitiveKey(key: string, extra: string[]): boolean {
  const normalized = key.toLowerCase().replace(/[-.]/g, "_");
  return [...DEFAULT_SENSITIVE_KEYS, ...extra].some(
    (s) => normalized === s || normalized.endsWith(`_${s}`),
  );
}

function redactValue(
  value: unknown,
  path: string,
  extraKeys: string[],
  redactedPaths: string[],
): unknown {
  if (value === null || value === undefined) return value;

  if (Array.isArray(value)) {
    return value.map((item, i) =>
      redactValue(item, `${path}[${i}]`, extraKeys, redactedPaths),
    );
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;

    // Audit field-change objects: { field, before, after }
    if (typeof obj.field === "string" && isSensitiveKey(obj.field, extraKeys)) {
      const out: Record<string, unknown> = { ...obj };
      if ("before" in out && out.before !== undefined) {
        out.before = REDACTED;
        redactedPaths.push(path ? `${path}.before` : "before");
      }
      if ("after" in out && out.after !== undefined) {
        out.after = REDACTED;
        redactedPaths.push(path ? `${path}.after` : "after");
      }
      return out;
    }

    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      const childPath = path ? `${path}.${k}` : k;
      if (isSensitiveKey(k, extraKeys)) {
        out[k] = REDACTED;
        redactedPaths.push(childPath);
      } else {
        out[k] = redactValue(v, childPath, extraKeys, redactedPaths);
      }
    }
    return out;
  }

  return value;
}

export interface RedactionResult<T> {
  value: T;
  redacted_fields: string[];
}

/**
 * Deep-redact sensitive keys from an object graph.
 * Does not mutate the input.
 */
export function redactSensitive<T>(
  input: T,
  extraKeys: string[] = [],
): RedactionResult<T> {
  const redacted_fields: string[] = [];
  const value = redactValue(input, "", extraKeys, redacted_fields) as T;
  return { value, redacted_fields };
}
