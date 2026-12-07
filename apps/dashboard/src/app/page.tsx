import Link from "next/link";
import { getFacets, searchEvents } from "@/lib/api";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function InvestigatePage({ searchParams }: PageProps) {
  const params = await searchParams;
  let result = { items: [], total: 0 } as Awaited<
    ReturnType<typeof searchEvents>
  >;
  let facets = {
    activities: [] as string[],
    types: [] as string[],
    statuses: [] as Array<"success" | "failure" | "unknown">,
  };
  let error: string | null = null;

  try {
    const [events, meta] = await Promise.all([
      searchEvents({
        q: params.q,
        actor_id: params.actor_id,
        activity_name: params.activity_name,
        type: params.type,
        status: params.status,
        from: params.from,
        to: params.to,
        limit: params.limit ?? "50",
      }),
      getFacets(),
    ]);
    result = events;
    facets = meta;
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load events";
  }

  const hasFilters = Boolean(
    params.q ||
      params.actor_id ||
      params.activity_name ||
      params.type ||
      params.status ||
      params.from ||
      params.to,
  );

  return (
    <main>
      <form className="filters panel" method="get">
        <div className="filter-grid">
          <label className="field">
            <span>Search</span>
            <input
              name="q"
              placeholder="Actor, target, free text..."
              defaultValue={params.q ?? ""}
            />
          </label>

          <label className="field">
            <span>Activity</span>
            <select name="activity_name" defaultValue={params.activity_name ?? ""}>
              <option value="">All activities</option>
              {facets.activities.map((activity) => (
                <option key={activity} value={activity}>
                  {activity}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Event type</span>
            <select name="type" defaultValue={params.type ?? ""}>
              <option value="">All types</option>
              {facets.types.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Status</span>
            <select name="status" defaultValue={params.status ?? ""}>
              <option value="">Any status</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
              <option value="unknown">Unknown</option>
            </select>
          </label>

          <label className="field">
            <span>From date</span>
            <input type="date" name="from" defaultValue={params.from ?? ""} />
          </label>

          <label className="field">
            <span>To date</span>
            <input type="date" name="to" defaultValue={params.to ?? ""} />
          </label>

          <label className="field">
            <span>Actor ID</span>
            <input
              name="actor_id"
              placeholder="e.g. user-42"
              defaultValue={params.actor_id ?? ""}
            />
          </label>

          <div className="filter-actions">
            <button className="btn" type="submit">
              Apply filters
            </button>
            {hasFilters && (
              <Link className="btn secondary" href="/">
                Clear
              </Link>
            )}
          </div>
        </div>
      </form>

      <div className="panel">
        <div className="meta-row">
          <span>
            {error
              ? "Error"
              : `${result.total} event${result.total === 1 ? "" : "s"}`}
            {!error && hasFilters ? " matching filters" : ""}
          </span>
          <Link className="btn secondary" href="/integrity">
            Verify integrity
          </Link>
        </div>

        {error && <div className="status-banner bad">{error}</div>}

        {!error && result.items.length === 0 && (
          <div className="empty">
            {hasFilters
              ? "No events match these filters. Try widening the date range or clearing filters."
              : "No audit events yet. Emit events via the SDK or POST /v1/events."}
          </div>
        )}

        <ul className="timeline">
          {result.items.map((event) => (
            <li key={event.id}>
              <Link href={`/events/${event.id}`} className="event-row">
                <div className="event-time">
                  {new Date(event.time).toLocaleString()}
                </div>
                <div>
                  <div className="event-title">{event.data.activity_name}</div>
                  <div className="event-sub">
                    {event.type} · actor {event.data.actor.id}
                    {event.data.target ? ` → ${event.data.target.id}` : ""}
                    {event.data.integrity
                      ? ` · seq ${event.data.integrity.sequence}`
                      : ""}
                  </div>
                </div>
                <span className={`badge ${event.data.status}`}>
                  {event.data.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
