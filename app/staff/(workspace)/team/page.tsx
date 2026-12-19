import { redirect } from "next/navigation";
import { eq, desc } from "drizzle-orm";
import { getDb } from "@/db";
import { staff } from "@/db/schema";
import { requireViewer } from "@/lib/viewer";
import { AccessForm } from "@/components/forms";
export const dynamic = "force-dynamic";
export default async function Team() {
  const v = await requireViewer();
  if (v.role !== "admin") redirect("/staff");
  const members = await getDb()
    .select()
    .from(staff)
    .where(eq(staff.orgId, v.orgId))
    .orderBy(desc(staff.createdAt));
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Staff access</h1>
          <p className="muted">
            Ask staff to sign in through the staff portal and request access.
            Verify each email before approving it.
          </p>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>Accounts and requests</h2>
        </div>
        {members.map((m) => (
          <div key={m.id} className="team-row">
            <div className="grow">
              <strong>{m.name}</strong>
              <p className="muted">{m.email}</p>
              <small>{m.role === "pending" ? "Awaiting review" : m.role}</small>
            </div>
            {!m.ownerKey && <AccessForm id={m.id} role={m.role} />}
          </div>
        ))}
      </section>
    </>
  );
}
