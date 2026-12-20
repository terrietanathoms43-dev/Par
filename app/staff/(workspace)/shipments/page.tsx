export const dynamic = "force-dynamic";
import Link from "next/link";
import { Package, Plus, Search, ChevronRight } from "lucide-react";
import { requireViewer } from "@/lib/viewer";
import { Pager } from "@/components/pager";
import { listShipments, facilities } from "@/lib/dal";
import { Badge, Empty } from "@/components/ui";
import { RegisterForm } from "@/components/forms";
import { canScan, statuses, formatDate } from "@/lib/domain";
export default async function Shipments({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    date?: string;
    status?: string;
    facility?: string;
    new?: string;
    page?: string;
  }>;
}) {
  const v = await requireViewer();
  const params = await searchParams;
  const [{ rows, total, page, pages }, locations] = await Promise.all([
    listShipments(v, params),
    facilities(v),
  ]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Shipments</h1>
          <p className="muted">Register, locate and track every parcel.</p>
        </div>
        {canScan(v.role) && (
          <Link className="button primary" href="/staff/shipments?new=1">
            <Plus size={17} /> Register parcel
          </Link>
        )}
      </div>
      {params.new && canScan(v.role) && (
        <section className="panel form-panel">
          <div className="panel-head">
            <h2>New parcel</h2>
            <Link className="inline-link" href="/staff/shipments">
              Close
            </Link>
          </div>
          <RegisterForm initialRequestId={crypto.randomUUID()} />
        </section>
      )}
      <section className="panel">
        <form className="filter-row parcel-filters" action="/staff/shipments">
          <div className="input-group search-control">
            <Search size={17} />
            <input
              name="q"
              aria-label="Search shipments"
              placeholder="Tracking number or destination"
              defaultValue={params.q}
            />
          </div>
          <select
            name="status"
            aria-label="Filter status"
            defaultValue={params.status ?? ""}
          >
            <option value="">All statuses</option>
            <option value="movement">Active shipments</option>
            {statuses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            name="facility"
            aria-label="Filter facility"
            defaultValue={params.facility ?? ""}
          >
            <option value="">All facilities</option>
            {locations.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input
            type="date"
            name="date"
            aria-label="Registration date"
            title="Registration date"
            defaultValue={params.date}
          />
          <button className="button secondary">Apply filters</button>
        </form>
        <div className="panel-head">
          <h2>
            {total} {total === 1 ? "shipment" : "shipments"}
          </h2>
          {(params.date || params.q || params.status || params.facility) && (
            <Link href="/staff/shipments" className="inline-link">
              Clear filters
            </Link>
          )}
        </div>
        {rows.length ? (
          rows.map((p) => (
            <Link
              className="shipment-row"
              href={"/staff/shipments/" + p.id}
              key={p.id}
            >
              <div className="parcel-glyph">
                <Package size={20} />
              </div>
              <div className="grow">
                <strong className="mono">{p.tracking}</strong>
                <small>
                  {p.description} · {p.destination}
                </small>
              </div>
              <div className="list-facility">
                <strong>{p.facility}</strong>
                <small>{formatDate(p.updatedAt)}</small>
              </div>
              <Badge status={p.status} />
              <ChevronRight size={16} />
            </Link>
          ))
        ) : params.date ||
          params.q ||
          params.status ||
          params.facility ||
          params.page ? (
          <Empty
            message="No matching shipments."
            href="/staff/shipments"
            label="Clear filters"
          />
        ) : (
          <Empty message="No shipments yet." />
        )}
      </section>
      <Pager
        base="/staff/shipments"
        page={page}
        pages={pages}
        params={params}
      />
    </>
  );
}
