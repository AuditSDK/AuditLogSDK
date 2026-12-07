import Link from "next/link";
import { verifyIntegrity } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function IntegrityPage() {
  let result: Awaited<ReturnType<typeof verifyIntegrity>> | null = null;
  let error: string | null = null;

  try {
    result = await verifyIntegrity();
  } catch (err) {
    error = err instanceof Error ? err.message : "Verification failed";
  }

  return (
    <main>
      <div className="meta-row">
        <Link href="/">← Investigation</Link>
      </div>

      <section className="panel">
        <h1 style={{ marginTop: 0 }}>Tamper-evident chain</h1>
        <p style={{ color: "var(--text-muted)" }}>
          Each event is hashed and linked to the previous event for the tenant.
          Corrections create new events; silent mutation breaks the chain.
        </p>

        {error && <div className="status-banner bad">{error}</div>}

        {result && (
          <div className={`status-banner ${result.valid ? "ok" : "bad"}`}>
            {result.valid
              ? `Chain valid — checked ${result.checked} event(s).`
              : `Chain invalid at ${result.broken_at ?? "unknown"} (${result.reason}) — checked ${result.checked}.`}
          </div>
        )}

        {result && (
          <dl className="kv">
            <dt>Valid</dt>
            <dd>{String(result.valid)}</dd>
            <dt>Checked</dt>
            <dd>{result.checked}</dd>
            {result.broken_at && (
              <>
                <dt>Broken at</dt>
                <dd>
                  <Link href={`/events/${result.broken_at}`}>
                    {result.broken_at}
                  </Link>
                </dd>
              </>
            )}
            {result.reason && (
              <>
                <dt>Reason</dt>
                <dd>{result.reason}</dd>
              </>
            )}
          </dl>
        )}
      </section>
    </main>
  );
}
