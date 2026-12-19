import {
  canScan,
  canResolve,
  canTransition,
  transitions,
  trackFormat,
  issueTypes,
  statuses,
  type Role,
  type Status,
} from "./domain.ts";

export type Viewer = { id: string; orgId: string; name: string; role: Role };
export type Result = {
  ok: boolean;
  message: string;
  id?: string;
  tracking?: string;
};
const uid = () => crypto.randomUUID();
const fail = (message: string): Result => ({ ok: false, message });
const success = (message: string, values: Partial<Result> = {}): Result => ({
  ok: true,
  message,
  ...values,
});
export const org = "parceliq";
const field = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const valid = (s: string, min = 1, max = 100) =>
  s.length >= min && s.length <= max;
const request = (f: FormData) => field(f, "requestId");
const validKey = (s: string) =>
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
    s,
  );
const guard = "EXISTS (SELECT 1 FROM staff WHERE id=? AND org_id=? AND role=?)";
const actor = (v: Viewer) => [v.id, v.orgId, v.role];
const authorized = (v: Viewer) =>
  v && ["admin", "operations", "support"].includes(v.role);
const stale = () =>
  fail("The record or your access changed. Refresh and try again.");
const trackingNumber = () =>
  "PQ-" +
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) =>
    x.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase();

export function records(db: D1Database) {
  const q = (sql: string, ...values: (string | number | null)[]) =>
    db.prepare(sql).bind(...values);
  async function lookup(code: string) {
    const tracking = code.trim().toUpperCase();
    if (!trackFormat.test(tracking)) return null;
    const rows = await q(
      `SELECT e.status,e.facility,e.created_at AS createdAt FROM shipments s
   JOIN scan_events e ON e.shipment_id=s.id AND s.org_id=e.org_id
   WHERE s.tracking=? AND s.org_id=? ORDER BY e.version DESC`,
      tracking,
      org,
    ).all<{ status: string; facility: string; createdAt: number }>();
    const latest = rows.results[0];
    if (!latest) return null;
    return {
      tracking,
      status: latest.status,
      facility: latest.facility,
      updatedAt: latest.createdAt,
      timeline: rows.results,
    };
  }
  async function register(v: Viewer, f: FormData): Promise<Result> {
    if (!canScan(v.role)) return fail("Operations access required.");
    const description = field(f, "description"),
      destination = field(f, "destination"),
      facility = field(f, "facility"),
      key = request(f);
    if (
      !valid(description, 2) ||
      !valid(destination, 2) ||
      !valid(facility, 2) ||
      !validKey(key)
    )
      return fail("Complete the description, destination and facility.");
    const id = uid(),
      tracking = trackingNumber(),
      now = Date.now();
    await db.batch([
      q(
        `INSERT INTO shipments (id,org_id,tracking,description,destination,facility,status,created_at,updated_at,request_id)
      SELECT ?,?,?,?,?,?,'Registered',?,?,? WHERE ${guard} ON CONFLICT(org_id,request_id) DO NOTHING`,
        id,
        v.orgId,
        tracking,
        description,
        destination,
        facility,
        now,
        now,
        key,
        ...actor(v),
      ),
      q(
        `INSERT INTO scan_events (id,org_id,shipment_id,status,facility,note,actor_id,request_id,created_at,version)
    SELECT ?,org_id,id,status,facility,'',?,request_id,created_at,0 FROM shipments WHERE id=? AND org_id=?`,
        uid(),
        v.id,
        id,
        v.orgId,
      ),
    ]);
    const stored = await q(
      `SELECT s.id,s.tracking FROM shipments s JOIN scan_events e ON e.shipment_id=s.id AND e.version=0
    WHERE s.request_id=? AND s.org_id=? AND e.actor_id=? AND ${guard}`,
      key,
      v.orgId,
      v.id,
      ...actor(v),
    ).first<{ id: string; tracking: string }>();
    return stored ? success("Parcel registered.", stored) : stale();
  }
  async function scan(v: Viewer, f: FormData): Promise<Result> {
    if (!canScan(v.role)) return fail("Operations access required.");
    const tracking = field(f, "tracking").toUpperCase(),
      status = field(f, "status") as Status,
      facility = field(f, "facility"),
      note = field(f, "note"),
      key = request(f);
    if (
      !trackFormat.test(tracking) ||
      !statuses.includes(status) ||
      !valid(facility, 2) ||
      note.length > 500 ||
      !validKey(key)
    )
      return fail("Check the tracking number, milestone and facility.");
    if (status === "Exception" && !note)
      return fail("Enter a reason for this exception.");
    const p = await q(
      "SELECT id,version,status FROM shipments WHERE tracking=? AND org_id=?",
      tracking,
      v.orgId,
    ).first<{ id: string; version: number; status: Status }>();
    if (!p) return fail("Parcel not found.");
    const duplicate = () =>
      q(
        "SELECT id FROM scan_events WHERE request_id=? AND org_id=? AND actor_id=? AND shipment_id=?",
        key,
        v.orgId,
        v.id,
        p.id,
      ).first();
    if (await duplicate())
      return success("Scan already recorded.", { id: p.id });
    if (!canTransition(p.status, status))
      return fail(
        transitions[p.status].length
          ? "Current milestone is " +
              p.status +
              ". Choose " +
              transitions[p.status].join(" or ") +
              "."
          : "This parcel is already " + p.status.toLowerCase() + ".",
      );
    const event = uid(),
      now = Date.now(),
      iid = uid();
    // A version match admits exactly one transition. All subsequent writes require this new event ID.
    const batch = [
      q(
        `INSERT INTO scan_events (id,org_id,shipment_id,status,facility,note,actor_id,request_id,created_at,version)
       SELECT ?,org_id,id,?,?,?,?,?,?,version+1 FROM shipments WHERE id=? AND org_id=? AND version=? AND ${guard}
       ON CONFLICT(org_id,request_id) DO NOTHING`,
        event,
        status,
        facility,
        note,
        v.id,
        key,
        now,
        p.id,
        v.orgId,
        p.version,
        ...actor(v),
      ),
      q(
        `UPDATE shipments SET version=version+1,status=?,facility=?,updated_at=?
       WHERE id=? AND org_id=? AND EXISTS(SELECT 1 FROM scan_events WHERE id=?)`,
        status,
        facility,
        now,
        p.id,
        v.orgId,
        event,
      ),
    ];
    if (status === "Exception")
      batch.push(
        q(
          `INSERT INTO issues (id,org_id,shipment_id,type,priority,description,status,created_at,request_id)
      SELECT ?,org_id,shipment_id,'Delivery exception','High',note,'Open',created_at,? FROM scan_events
      WHERE id=? AND NOT EXISTS(SELECT 1 FROM issues WHERE org_id=? AND shipment_id=? AND status!='Resolved')`,
          iid,
          uid(),
          event,
          v.orgId,
          p.id,
        ),
        q(
          `INSERT INTO issue_activity (id,org_id,issue_id,actor_id,note,created_at,version,request_id)
      SELECT ?,org_id,id,?,'Opened from an exception scan',created_at,0,? FROM issues WHERE id=?`,
          uid(),
          v.id,
          uid(),
          iid,
        ),
      );
    const [insert] = await db.batch(batch);
    if (!insert.meta.changes && !(await duplicate())) return stale();
    return success("Scan recorded.", { id: p.id });
  }
  async function open(v: Viewer, f: FormData) {
    if (!authorized(v)) return fail("Staff access required.");
    const tracking = field(f, "tracking").toUpperCase(),
      description = field(f, "description"),
      priority = field(f, "priority"),
      type = field(f, "type"),
      key = request(f);
    if (
      !validKey(key) ||
      !trackFormat.test(tracking) ||
      !valid(description, 3, 500) ||
      !["Low", "Normal", "High"].includes(priority) ||
      !issueTypes.some((x) => x === type)
    )
      return fail("Check the tracking number and issue details.");
    const id = uid(),
      now = Date.now();
    const [insert] = await db.batch([
      q(
        `INSERT INTO issues (id,org_id,shipment_id,type,priority,description,status,created_at,request_id)
       SELECT ?,org_id,id,?,?,?,'Open',?,? FROM shipments WHERE tracking=? AND org_id=? AND ${guard}
       ON CONFLICT(org_id,request_id) DO NOTHING`,
        id,
        type,
        priority,
        description,
        now,
        key,
        tracking,
        v.orgId,
        ...actor(v),
      ),
      q(
        `INSERT INTO issue_activity (id,org_id,issue_id,actor_id,note,created_at,version,request_id)
       SELECT ?,org_id,id,?,'Issue opened',created_at,0,? FROM issues WHERE id=?`,
        uid(),
        v.id,
        uid(),
        id,
      ),
    ]);
    if (!insert.meta.changes)
      return (await q(
        "SELECT id FROM issues WHERE request_id=? AND org_id=?",
        key,
        v.orgId,
      ).first())
        ? success("Issue already recorded.")
        : fail("Parcel not found or staff access changed.");
    return success("Issue created.");
  }
  async function update(v: Viewer, f: FormData) {
    if (!canResolve(v.role)) return fail("Support access required.");
    const id = field(f, "id"),
      action = field(f, "action"),
      note = field(f, "note"),
      key = request(f);
    if (
      !validKey(key) ||
      !valid(id) ||
      !["assign", "resolve", "note", "reopen"].includes(action) ||
      note.length > 500
    )
      return fail("Check the case action.");
    if (action !== "assign" && !note)
      return fail("Enter a note or resolution.");
    const c = await q(
      "SELECT status,owner,resolution,version FROM issues WHERE id=? AND org_id=?",
      id,
      v.orgId,
    ).first<{
      status: string;
      owner: string | null;
      resolution: string | null;
      version: number;
    }>();
    if (!c) return fail("Issue not found.");
    if ((action === "reopen") !== (c.status === "Resolved"))
      return fail(
        "The issue status changed. Refresh to check the latest update.",
      );
    const status =
      action === "resolve"
        ? "Resolved"
        : action === "reopen"
          ? "Open"
          : action === "assign"
            ? "In progress"
            : c.status;
    const owner =
      action === "assign"
        ? v.name
        : action === "resolve"
          ? (c.owner ?? v.name)
          : c.owner;
    const event = uid(),
      now = Date.now();
    const [added] = await db.batch([
      q(
        `INSERT INTO issue_activity (id,org_id,issue_id,actor_id,note,created_at,version,request_id)
       SELECT ?,org_id,id,?,?,?,version+1,? FROM issues WHERE id=? AND org_id=? AND version=? AND ${guard}
       ON CONFLICT(org_id,request_id) DO NOTHING`,
        event,
        v.id,
        action + ": " + (note || v.name),
        now,
        key,
        id,
        v.orgId,
        c.version,
        ...actor(v),
      ),
      q(
        `UPDATE issues SET status=?,owner=?,resolution=?,version=version+1
       WHERE id=? AND org_id=? AND EXISTS(SELECT 1 FROM issue_activity WHERE id=?)`,
        status,
        owner,
        action === "resolve" ? note : action === "reopen" ? null : c.resolution,
        id,
        v.orgId,
        event,
      ),
    ]);
    return added.meta.changes ? success("Case updated.") : stale();
  }
  return { lookup, register, scan, open, update };
}
