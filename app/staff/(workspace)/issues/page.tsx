export const dynamic = "force-dynamic";
import { Pager } from "@/components/pager";
import Link from "next/link";
import { Plus, LifeBuoy } from "lucide-react";
import { requireViewer } from "@/lib/viewer";
import { listIssues, issueHistory } from "@/lib/dal";
import { Badge, Empty } from "@/components/ui";
import { IssueForm, CaseForm } from "@/components/forms";
import { canResolve, formatDate } from "@/lib/domain";
export default async function Issues({
  searchParams,
}: {
  searchParams: Promise<{
    new?: string;
    status?: string;
    case?: string;
    tracking?: string;
    page?: string;
  }>;
}) {
  const v = await requireViewer();
  const params = await searchParams;
  const { rows, page, pages } = await listIssues(v, params);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Delivery issues</h1>
          <p className="muted">
            Investigate exceptions and keep deliveries moving.
          </p>
        </div>
        <Link className="button primary" href="/staff/issues?new=1">
          <Plus size={17} /> Open issue
        </Link>
      </div>
      {params.new && (
        <section className="panel form-panel">
          <div className="panel-head">
            <h2>New delivery issue</h2>
            <Link href="/staff/issues" className="inline-link">
              Close
            </Link>
          </div>
          <IssueForm
            tracking={
              typeof params.tracking === "string" ? params.tracking : ""
            }
            initialRequestId={crypto.randomUUID()}
          />
        </section>
      )}
      <div className="filter-tabs">
        {[
          ["", "All"],
          ["unresolved", "Unresolved"],
          ["Open", "Open"],
          ["In progress", "In progress"],
          ["Resolved", "Resolved"],
        ].map(([s, label]) => (
          <Link
            key={label}
            className={(params.status ?? "") === s ? "active" : ""}
            href={
              "/staff/issues" + (s ? "?status=" + encodeURIComponent(s) : "")
            }
          >
            {label}
          </Link>
        ))}
      </div>
      <div className="case-grid">
        {rows.length ? (
          await Promise.all(
            rows.map(async ({ issue, tracking }) => (
              <article className="panel case-card" key={issue.id}>
                <div className="panel-head">
                  <div className="row">
                    <span className="status-icon red">
                      <LifeBuoy size={18} />
                    </span>
                    <div>
                      <h2>{issue.type}</h2>
                      <Link
                        className="mono inline-link"
                        href={"/staff/shipments/" + issue.shipmentId}
                      >
                        {tracking}
                      </Link>
                    </div>
                  </div>
                  <Badge status={issue.status} />
                </div>
                <div className="panel-body">
                  <div className="row justify">
                    <span className="muted">{formatDate(issue.createdAt)}</span>
                    <strong>{issue.priority} priority</strong>
                  </div>
                  <p>{issue.description}</p>
                  <p className="muted">
                    Assigned to: {issue.owner ?? "Unassigned"}
                  </p>
                  {issue.resolution && (
                    <p className="feedback success">{issue.resolution}</p>
                  )}
                  {(await issueHistory(v, issue.id)).map((a) => (
                    <p className="history-note" key={a.id}>
                      {a.note} · {a.author} · {formatDate(a.at)}
                    </p>
                  ))}
                  {canResolve(v.role) && (
                    <CaseForm
                      initialRequestId={crypto.randomUUID()}
                      id={issue.id}
                      status={issue.status}
                    />
                  )}
                </div>
              </article>
            )),
          )
        ) : (
          <Empty message="No delivery issues match this filter." />
        )}
      </div>
      <Pager base="/staff/issues" page={page} pages={pages} params={params} />
    </>
  );
}
