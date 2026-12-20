export const dynamic = "force-dynamic";

import Link from "next/link";
import { notFound } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ScanLine } from "lucide-react";
import { requireViewer } from "@/lib/viewer";
import { shipmentDetail } from "@/lib/dal";
import { Badge, Timeline, CopyButton } from "@/components/ui";
import { PrintLabel, VoidForm, ScanForm } from "@/components/forms";
import { legacyStatus, canScan, formatDate } from "@/lib/domain";
export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const v = await requireViewer();
  const found = await shipmentDetail(v, (await params).id);
  if (!found) notFound();
  const { parcel, timeline, cases } = found;
  const options = timeline
    .filter((e) => e.version > 0 && !e.reason && e.status !== "Exception")
    .map((e) => ({
      id: e.id,
      label:
        "#" +
        e.version +
        " · " +
        legacyStatus(e.status) +
        " · " +
        e.facility +
        " · " +
        new Date(e.createdAt).toLocaleString("en-JM", {
          timeZone: "America/Jamaica",
        }),
    }));
  return (
    <>
      <Link href="/staff/shipments" className="inline-link back">
        <ArrowLeft size={16} /> Shipments
      </Link>
      <div className="page-heading">
        <div>
          <h1 className="mono">{parcel.tracking}</h1>
          <p className="muted">
            {parcel.description} · {parcel.destination}
          </p>
        </div>
        {canScan(v.role) && (
          <Link
            className="button primary"
            href={"/staff/scan?tracking=" + parcel.tracking}
          >
            <ScanLine size={18} /> Record scan
          </Link>
        )}
      </div>
      <div className="detail-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Shipment timeline</h2>
            <Badge status={parcel.status} />
          </div>
          <div className="panel-body">
            <p className="muted">
              Latest facility: {parcel.facility} · Updated{" "}
              {formatDate(parcel.updatedAt)}
            </p>
            <Timeline
              events={timeline.map((e) => ({
                ...e,
                status: legacyStatus(e.status),
              }))}
            />
            {canScan(v.role) && (
              <>
                <details className="parcel-fold">
                  <summary>Record a scan</summary>
                  <ScanForm
                    tracking={parcel.tracking}
                    initialRequestId={crypto.randomUUID()}
                  />
                </details>
                {options.length > 0 && (
                  <VoidForm tracking={parcel.tracking} options={options} />
                )}
              </>
            )}
            <h3>Delivery issues</h3>
            {cases.length === 0 && <p className="muted">No issues reported.</p>}
            {cases.map((c) => (
              <p key={c.id}>
                <Link
                  className="inline-link"
                  href={"/staff/issues?case=" + c.id}
                >
                  {c.type} · {c.status} · {c.owner ?? "Unassigned"}
                </Link>
              </p>
            ))}
            <Link
              className="inline-link"
              href={"/staff/issues?new=1&tracking=" + parcel.tracking}
            >
              Open delivery issue
            </Link>
          </div>
        </section>
        <section className="panel label-panel">
          <div className="panel-head">
            <h2>Parcel label</h2>
          </div>
          <div className="panel-body label-content">
            {/* Printable QR is generated from the tracking identifier only. */}
            <QRCodeSVG
              value={parcel.tracking}
              title={"QR code for " + parcel.tracking}
              size={200}
              marginSize={3}
            />
            <strong className="mono">{parcel.tracking}</strong>
            <p>
              {parcel.sender} · {parcel.origin}
            </p>
            <strong>{parcel.recipient}</strong>
            <p>{parcel.address}</p>
            <p>
              {[parcel.destination, parcel.region].filter(Boolean).join(", ")}
            </p>
            {parcel.eta && (
              <p>
                Estimated delivery ·{" "}
                {formatDate(parcel.eta + "T12:00:00-05:00")}
              </p>
            )}
            <CopyButton value={parcel.tracking} label="Copy tracking number" />
            <CopyButton
              value={
                "https://parceliq-tracking.vercel.app/?tracking=" +
                parcel.tracking
              }
              label="Copy tracking link"
            />
            <PrintLabel />
            <Link
              className="inline-link"
              href={
                "https://parceliq-tracking.vercel.app/?tracking=" +
                parcel.tracking
              }
            >
              View public tracking
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
