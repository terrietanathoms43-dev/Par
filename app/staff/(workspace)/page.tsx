export const dynamic = "force-dynamic";
import Link from "next/link";
import {
  Package,
  Truck,
  CheckCircle2,
  LifeBuoy,
  ArrowRight,
  ScanLine,
  Plus,
  ChevronRight,
  MapPin,
  ArrowUpRight,
} from "lucide-react";
import { requireViewer } from "@/lib/viewer";
import {
  listShipments,
  listIssues,
  breakdown,
  attentionCount,
} from "@/lib/dal";
import { Badge, Empty } from "@/components/ui";
import { canScan, formatDate } from "@/lib/domain";
export default async function Overview() {
  const viewer = await requireViewer();
  const [
    { rows: parcels, total },
    { rows: open, total: unresolved },
    sum,
    attention,
  ] = await Promise.all([
    listShipments(viewer, {}, 6),
    listIssues(viewer, { status: "unresolved" }, 4),
    breakdown(viewer),
    attentionCount(viewer),
  ]);
  const active = sum([
    "Picked up",
    "In transit",
    "Delivery attempted",
    "Out for delivery",
  ]);
  const delivered = sum(["Delivered"]);
  const tiles = [
    {
      label: "Total shipments",
      value: total,
      icon: Package,
      color: "gray",
      href: "/staff/shipments",
    },
    {
      label: "In progress",
      value: active,
      icon: Truck,
      color: "blue",
      href: "/staff/shipments?status=movement",
    },
    {
      label: "Delivered",
      value: delivered,
      icon: CheckCircle2,
      color: "green",
      href: "/staff/shipments?status=Delivered",
    },
    {
      label: "Unresolved issues",
      value: unresolved,
      icon: LifeBuoy,
      color: "red",
      href: "/staff/issues?status=unresolved",
    },
  ];
  const buckets = [
    {
      label: "Not yet collected",
      statuses: ["Label created"],
      color: "registered",
    },
    {
      label: "In progress",
      statuses: [
        "Picked up",
        "In transit",
        "Delivery attempted",
        "Out for delivery",
      ],
      color: "transit",
    },

    { label: "Delivered", statuses: ["Delivered"], color: "delivered" },
    {
      label: "Returned",
      statuses: ["Returned"],
      color: "exception",
    },
  ].map((b) => ({ ...b, count: sum(b.statuses) }));
  return (
    <>
      <div className="page-heading overview-heading">
        <div>
          <h1>Good to see you, {viewer.name.split(" ")[0]}.</h1>
          <p className="muted">
            Monitor your shipments and take care of delivery exceptions.
          </p>
        </div>
        {canScan(viewer.role) && (
          <Link className="button primary" href="/staff/shipments?new=1">
            <Plus size={18} /> Register parcel
          </Link>
        )}
      </div>
      <div className="stat-grid">
        {tiles.map((t) => (
          <Link className="stat panel" href={t.href} key={t.label}>
            <div className="stat-top">
              <div className={"stat-icon " + t.color}>
                <t.icon size={20} />
              </div>
              <ArrowUpRight size={16} className="muted" />
            </div>
            <strong>{t.value}</strong>
            <span>{t.label}</span>
          </Link>
        ))}
      </div>
      <div className="overview-middle">
        <section className="panel flow-panel">
          <div className="panel-head">
            <div>
              <h2>Shipment breakdown</h2>
              <p className="muted">Current status of all parcels</p>
            </div>
            <strong className="flow-total">
              {total}
              <small> total</small>
            </strong>
          </div>
          <div className="panel-body">
            <div
              className="distribution-bar"
              role="img"
              aria-label={buckets
                .map((b) => b.label + ": " + b.count)
                .join(", ")}
            >
              {buckets
                .filter((b) => b.count > 0)
                .map((b) => (
                  <span
                    className={"distribution-segment " + b.color}
                    style={{ flex: b.count }}
                    key={b.label}
                  />
                ))}
              {!total && (
                <span style={{ flex: 1, background: "var(--surface)" }} />
              )}
            </div>
            <div className="distribution-legend">
              {buckets.map((b) => (
                <div key={b.label}>
                  <span className={"legend-dot " + b.color} />
                  <span>{b.label}</span>
                  <strong>{b.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="scan-callout panel">
          <div className="scan-callout-art" aria-hidden="true">
            <span className="orbit orbit-one" />
            <span className="orbit orbit-two" />
            <Package size={63} strokeWidth={1.25} />
            <span className="scan-mini">
              <ScanLine size={27} />
            </span>
            <MapPin className="scan-pin" size={25} />
          </div>
          <div>
            <h2>
              {canScan(viewer.role)
                ? "Ready for the next scan?"
                : "Resolve delivery issues"}
            </h2>
            <p>
              {canScan(viewer.role)
                ? "Update a parcel’s journey in seconds."
                : "Review open cases and record the outcome."}
            </p>
            <Link
              className="button primary"
              href={canScan(viewer.role) ? "/staff/scan" : "/staff/issues"}
            >
              {canScan(viewer.role) ? (
                <ScanLine size={17} />
              ) : (
                <LifeBuoy size={17} />
              )}{" "}
              {canScan(viewer.role) ? "Scan parcel" : "Review issues"}{" "}
              <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Recent shipments</h2>
              <p className="muted">Latest parcel activity</p>
            </div>
            <Link href="/staff/shipments" className="inline-link">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {total ? (
            parcels.slice(0, 6).map((p) => (
              <Link
                className="shipment-row"
                href={"/staff/shipments/" + p.id}
                key={p.id}
              >
                <div className="parcel-glyph">
                  <Package size={19} />
                </div>
                <div className="grow">
                  <strong className="mono">{p.tracking}</strong>
                  <small>
                    {p.destination} · {formatDate(p.updatedAt)}
                  </small>
                </div>
                <Badge status={p.status} />
                <ChevronRight size={15} className="muted row-chevron" />
              </Link>
            ))
          ) : (
            <Empty message="No shipments yet." />
          )}
        </section>
        <section className="panel attention-panel">
          <div className="panel-head">
            <div>
              <h2>Needs attention</h2>
              <p className="muted">
                {attention} parcels · {unresolved} unresolved{" "}
                {unresolved === 1 ? "case" : "cases"}
              </p>
            </div>
            <Link className="inline-link" href="/staff/issues">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          {unresolved ? (
            open.slice(0, 4).map((x) => (
              <Link
                className="issue-preview"
                href={"/staff/issues?case=" + x.issue.id}
                key={x.issue.id}
              >
                <div className="row">
                  <span className="status-icon red">
                    <LifeBuoy size={18} />
                  </span>
                  <div className="grow">
                    <strong>{x.issue.type}</strong>
                    <small className="muted mono">{x.tracking}</small>
                  </div>
                  <Badge status={x.issue.status} />
                </div>
                <p>{x.issue.description}</p>
                <span className="inline-link">
                  Review case <ArrowRight size={14} />
                </span>
              </Link>
            ))
          ) : (
            <Empty message="No unresolved issues." />
          )}
        </section>
      </div>
    </>
  );
}
