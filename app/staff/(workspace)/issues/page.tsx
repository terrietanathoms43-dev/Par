export const dynamic = "force-dynamic";
import { Pager } from "@/components/pager";
import Link from "next/link";
import { Plus, LifeBuoy } from "lucide-react";
import { requireViewer } from "@/lib/viewer";
import {
  listIssues,
  issueHistory,
  supportTeam,
  shipmentDetail,
} from "@/lib/dal";
import { Badge, Empty, Timeline } from "@/components/ui";
import { IssueForm, CaseForm } from "@/components/forms";
import { canResolve, formatDate, issueTypes, legacyStatus } from "@/lib/domain";
export default async function Issues({
  searchParams,
}: {
  searchParams: Promise<{
    new?: string;
    assignee?: string;
    category?: string;
    priority?: string;
    status?: string;
    case?: string;
    tracking?: string;
    page?: string;
  }>;
}) {
  const v = await requireViewer();
  const params = await searchParams;
  const { rows, page, pages } = await listIssues(v, params);
  const team = await supportTeam(v);
  const detail =
    params.case && rows[0]
      ? await shipmentDetail(v, rows[0].issue.shipmentId)
      : null;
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
      <form className="filter-row parcel-filters panel" action="/staff/issues">
        <select
          aria-label="Issue status"
          name="status"
          defaultValue={params.status}
        >
          <option value="">All statuses</option>
          <option value="unresolved">Unresolved</option>
          <option>Open</option>
          <option>Investigating</option>
          <option>Resolved</option>
        </select>
        <select
          aria-label="Issue category"
          name="category"
          defaultValue={params.category}
        >
          <option value="">All categories</option>
          {issueTypes.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Issue priority"
          name="priority"
          defaultValue={params.priority}
        >
          <option value="">All priorities</option>
          <option>High</option>
          <option>Normal</option>
          <option>Low</option>
        </select>
        <select
          aria-label="Assigned staff"
          name="assignee"
          defaultValue={params.assignee}
        >
          <option value="">All staff</option>
          {team.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <button className="button secondary">Apply filters</button>
        <Link className="inline-link" href="/staff/issues">
          Clear
        </Link>
      </form>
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
                  {detail ? (
                    <details open className="parcel-fold">
                      <summary>Parcel timeline</summary>
                      <Timeline
                        events={detail.timeline.map((e) => ({
                          ...e,
                          status: legacyStatus(e.status),
                        }))}
                      />
                    </details>
                  ) : (
                    <Link
                      className="inline-link"
                      href={"/staff/issues?case=" + issue.id}
                    >
                      Review with timeline
                    </Link>
                  )}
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
                      key={issue.status}
                      team={team}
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
