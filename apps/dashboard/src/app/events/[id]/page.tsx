import Link from "next/link";
import { getEvent } from "@/lib/api";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EventDetailPage({ params }: PageProps) {
  const { id } = await params;
  let error: string | null = null;
  let event: Awaited<ReturnType<typeof getEvent>> | null = null;

  try {
    event = await getEvent(id);
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load event";
  }

  if (error || !event) {
    return (
      <main className="panel">
        <div className="status-banner bad">{error ?? "Not found"}</div>
        <Link href="/">← Back</Link>
      </main>
    );
  }

  return (
    <main>
      <div className="meta-row">
        <Link href="/">← Investigation</Link>
        <span className={`badge ${event.data.status}`}>{event.data.status}</span>
      </div>

      <div className="detail-grid">
        <section className="panel">
          <h1 style={{ marginTop: 0 }}>{event.data.activity_name}</h1>
          <dl className="kv">
            <dt>ID</dt>
            <dd>{event.id}</dd>
            <dt>Type</dt>
            <dd>{event.type}</dd>
            <dt>Time</dt>
            <dd>{event.time}</dd>
            <dt>Source</dt>
            <dd>{event.source}</dd>
            <dt>Tenant</dt>
            <dd>{event.data.tenant_id}</dd>
            <dt>Actor</dt>
            <dd>
              {event.data.actor.type}:{event.data.actor.id}
              {event.data.actor.email ? ` (${event.data.actor.email})` : ""}
            </dd>
            {event.data.target && (
              <>
                <dt>Target</dt>
                <dd>
                  {event.data.target.type}:{event.data.target.id}
                </dd>
              </>
            )}
            {event.data.correlation_id && (
              <>
                <dt>Correlation</dt>
                <dd>{event.data.correlation_id}</dd>
              </>
            )}
            {event.data.integrity && (
              <>
                <dt>Sequence</dt>
                <dd>{event.data.integrity.sequence}</dd>
                <dt>Event hash</dt>
                <dd>{event.data.integrity.event_hash}</dd>
                <dt>Prev hash</dt>
                <dd>{event.data.integrity.prev_hash ?? "(genesis)"}</dd>
              </>
            )}
            {event.data.redacted_fields &&
              event.data.redacted_fields.length > 0 && (
                <>
                  <dt>Redacted</dt>
                  <dd>{event.data.redacted_fields.join(", ")}</dd>
                </>
              )}
          </dl>
        </section>

        <section className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1rem" }}>Raw event</h2>
          <pre className="pre">{JSON.stringify(event, null, 2)}</pre>
        </section>
      </div>
    </main>
  );
}
