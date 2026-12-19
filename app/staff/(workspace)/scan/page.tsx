export const dynamic = "force-dynamic";

import { ScanLine } from "lucide-react";
import { requireViewer } from "@/lib/viewer";
import { canScan } from "@/lib/domain";
import { ScanForm } from "@/components/forms";
export default async function Scan({
  searchParams,
}: {
  searchParams: Promise<{ tracking?: string }>;
}) {
  const v = await requireViewer();
  const { tracking } = await searchParams;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Scan parcel</h1>
          <p className="muted">
            Capture a milestone and update the tracking timeline.
          </p>
        </div>
      </div>
      {canScan(v.role) ? (
        <div className="detail-grid">
          <section className="panel form-panel">
            <div className="panel-head">
              <h2>Record milestone</h2>
            </div>
            <ScanForm
              tracking={typeof tracking === "string" ? tracking : ""}
              initialRequestId={crypto.randomUUID()}
            />
          </section>
          <section className="panel scan-info">
            <ScanLine size={46} />
            <h2>One scan. One event.</h2>
            <p>
              Scan the QR label or enter the tracking number manually. Each
              valid milestone is added to the parcel’s history.
            </p>
          </section>
        </div>
      ) : (
        <p>Operations access required.</p>
      )}
    </>
  );
}
