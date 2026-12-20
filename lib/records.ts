import { trackingNumber } from "./number.mjs";
import { validDate, legacyStatus } from "./domain.ts";
import {
  canScan,
  canResolve,
  canTransition,
  transitions,
  validTracking,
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
const locationOK = (s: string) =>
  valid(s, 2, 100) && /^[\p{L}\p{M} .’',()-]+$/u.test(s);
export function records(db: D1Database) {
  const q = (sql: string, ...values: (string | number | null)[]) =>
    db.prepare(sql).bind(...values);
  async function lookup(code: string) {
    const tracking = code.trim().toUpperCase();
    if (!validTracking(tracking)) return null;
    const rows = await q(
      `SELECT e.status,e.facility,coalesce(e.occurred_at,e.created_at) AS createdAt, s.eta,
        EXISTS(SELECT 1 FROM issues i WHERE i.org_id=s.org_id AND i.shipment_id=s.id AND i.status!='Resolved') AS attention
        FROM shipments s JOIN scan_events e ON e.shipment_id=s.id AND s.org_id=e.org_id
        LEFT JOIN scan_voids v ON v.event_id=e.id
        WHERE s.tracking=? AND s.org_id=? AND v.id IS NULL AND e.status!='Exception'
        ORDER BY coalesce(e.occurred_at,e.created_at) DESC,e.version DESC`,
      tracking,
      org,
    ).all<{
      status: string;
      facility: string;
      createdAt: number;
      eta: string | null;
      attention: number;
    }>();
    const timeline = rows.results.map(({ status, facility, createdAt }) => ({
      status: legacyStatus(status),
      facility,
      createdAt,
    }));
    const latest = timeline[0];
    if (!latest) return null;
    return {
      tracking,
      status: latest.status,
      facility: latest.facility,
      updatedAt: latest.createdAt,
      timeline,
      eta: rows.results[0].eta,
      needsAttention: !!rows.results[0].attention,
    };
  }
  async function register(v: Viewer, f: FormData): Promise<Result> {
    if (!canScan(v.role)) return fail("Operations access required.");
    const description = field(f, "description"),
      destination = field(f, "destination"),
      facility = field(f, "facility").replace(/\s+/g, " "),
      sender = field(f, "sender"),
      recipient = field(f, "recipient"),
      region = field(f, "region"),
      address = field(f, "address"),
      eta = field(f, "eta"),
      key = request(f);
    if (
      !valid(description, 2) ||
      !valid(destination, 2) ||
      !locationOK(facility) ||
      !valid(sender) ||
      !valid(recipient) ||
      !valid(region) ||
      !valid(address, 3, 300) ||
      (eta && !validDate(eta)) ||
      !validKey(key)
    )
      return fail(
        "Check the sender, recipient, address, public origin, description and delivery date.",
      );
    const id = uid(),
      tracking = trackingNumber(),
      now = Date.now();
    await db.batch([
      q(
        `INSERT INTO shipments (id,org_id,tracking,description,destination,facility,status,created_at,updated_at,request_id,sender,recipient,origin,region,address,eta)
      SELECT ?,?,?,?,?,?,'Label created',?,?,?,?,?,?,?,?,? WHERE ${guard} ON CONFLICT(org_id,request_id) DO NOTHING`,
        id,
        v.orgId,
        tracking,
        description,
        destination,
        facility,
        now,
        now,
        key,
        sender,
        recipient,
        facility,
        region,
        address,
        eta || null,
        ...actor(v),
      ),
      q(
        `INSERT INTO scan_events (id,org_id,shipment_id,status,facility,note,actor_id,request_id,created_at,version,occurred_at)
    SELECT ?,org_id,id,status,facility,'',?,request_id,created_at,0,created_at FROM shipments WHERE id=? AND org_id=?`,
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
  type EventRow = {
    id: string;
    status: Status;
    facility: string;
    at: number;
    version: number;
  };
  async function history(v: Viewer, tracking: string) {
    const parcel = await q(
      "SELECT id,version FROM shipments WHERE tracking=? AND org_id=?",
      tracking,
      v.orgId,
    ).first<{ id: string; version: number }>();
    if (!parcel) return null;
    const rows = await q(
      `SELECT e.id,e.status,e.facility,e.version,coalesce(e.occurred_at,e.created_at) AS at
      FROM scan_events e LEFT JOIN scan_voids x ON x.event_id=e.id
      WHERE e.org_id=? AND e.shipment_id=? AND x.id IS NULL AND e.status!='Exception'
      ORDER BY coalesce(e.occurred_at,e.created_at), e.version`,
      v.orgId,
      parcel.id,
    ).all<EventRow>();
    const events = rows.results.map((e) => ({
      ...e,
      status: legacyStatus(e.status) as Status,
    }));
    return { ...parcel, events };
  }
  // A version check on the insert protects both the timeline and cached projection.
  function project(
    v: Viewer,
    id: string,
    latest: EventRow,
    table: "scan_voids" | "scan_events",
    writeId: string,
  ) {
    return q(
      `UPDATE shipments SET version=version+1,status=?,facility=?,updated_at=?
      WHERE id=? AND org_id=? AND EXISTS(SELECT 1 FROM ${table} WHERE id=?)`,
      latest.status,
      latest.facility,
      latest.at,
      id,
      v.orgId,
      writeId,
    );
  }
  async function scan(v: Viewer, f: FormData): Promise<Result> {
    if (!canScan(v.role)) return fail("Operations access required.");
    const tracking = field(f, "tracking").toUpperCase(),
      status = field(f, "status") as Status,
      facility = field(f, "facility").replace(/\s+/g, " "),
      note = field(f, "note"),
      key = request(f),
      occurred = field(f, "occurredAt"),
      now = Date.now();
    if (
      !validTracking(tracking) ||
      !statuses.includes(status) ||
      !locationOK(facility) ||
      note.length > 500 ||
      !validKey(key)
    )
      return fail(
        "Check the tracking number, milestone and public city or region.",
      );
    // datetime-local fields use Jamaica time, UTC-05:00 all year.
    const at = occurred ? Date.parse(occurred + "-05:00") : now;
    if (
      occurred &&
      (!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(
        occurred,
      ) ||
        !validDate(occurred.slice(0, 10)) ||
        !Number.isFinite(at) ||
        at > now)
    )
      return fail(
        "Choose a valid scan time in Jamaica, up to the current time.",
      );
    const p = await history(v, tracking);
    if (!p) return fail("Parcel not found.");
    const duplicate = () =>
      q(
        "SELECT id FROM scan_events WHERE request_id=? AND org_id=? AND actor_id=? AND shipment_id=? AND " +
          guard,
        key,
        v.orgId,
        v.id,
        p.id,
        ...actor(v),
      ).first();
    if (await duplicate())
      return success("Scan already recorded.", { id: p.id });
    if (
      p.events.some(
        (e) =>
          e.status === status &&
          e.facility.toLowerCase() === facility.toLowerCase() &&
          Math.abs(e.at - at) < 300000,
      )
    )
      return fail(
        "This milestone was already scanned here within five minutes.",
      );
    const after = p.events.findIndex((e) => e.at > at);
    const index = after < 0 ? p.events.length : after;
    const prev = p.events[index - 1],
      next = p.events[index];
    if (!prev) return fail("The scan must follow label creation.");
    if (!canTransition(prev.status, status)) {
      const options = transitions[prev.status];
      return fail(
        options.length
          ? "After " + prev.status + ", choose " + options.join(" or ") + "."
          : "This parcel is already " + prev.status.toLowerCase() + ".",
      );
    }
    if (next && !canTransition(status, next.status))
      return fail(
        "This scan conflicts with the next milestone, " + next.status + ".",
      );
    const event = { id: uid(), status, facility, at, version: p.version + 1 };
    const [insert] = await db.batch([
      q(
        `INSERT INTO scan_events (id,org_id,shipment_id,status,facility,note,actor_id,request_id,created_at,version,occurred_at)
         SELECT ?,org_id,id,?,?,?,?,?,?,version+1,? FROM shipments WHERE id=? AND org_id=? AND version=? AND ${guard}
         ON CONFLICT(org_id,request_id) DO NOTHING`,
        event.id,
        status,
        facility,
        note,
        v.id,
        key,
        now,
        at,
        p.id,
        v.orgId,
        p.version,
        ...actor(v),
      ),
      project(
        v,
        p.id,
        next ? p.events[p.events.length - 1] : event,
        "scan_events",
        event.id,
      ),
    ]);
    if (!insert.meta.changes && !(await duplicate())) return stale();
    return success("Scan recorded.", { id: p.id });
  }
  async function voidScan(v: Viewer, f: FormData): Promise<Result> {
    if (!canScan(v.role)) return fail("Operations access required.");
    const tracking = field(f, "tracking").toUpperCase(),
      reason = field(f, "reason"),
      event = field(f, "eventId"),
      key = request(f);
    if (
      !validTracking(tracking) ||
      !validKey(key) ||
      !validKey(event) ||
      !valid(reason, 1, 500)
    )
      return fail("Select a scan and give a reason.");
    const p = await history(v, tracking);
    if (!p) return fail("Parcel not found.");
    const i = p.events.findIndex((e) => e.id === event);
    if (i < 1) return fail("Select an active scan after label creation.");
    const next = p.events[i + 1];
    if (next && !canTransition(p.events[i - 1].status, next.status))
      return fail("Void the dependent scan first so the timeline stays valid.");
    const id = uid();
    const [added] = await db.batch([
      q(
        `INSERT INTO scan_voids(id,org_id,event_id,actor_id,reason,created_at,request_id)
        SELECT ?,org_id,?,?,?,?,? FROM shipments WHERE id=? AND org_id=? AND version=? AND ${guard}
        ON CONFLICT DO NOTHING`,
        id,
        event,
        v.id,
        reason,
        Date.now(),
        key,
        p.id,
        v.orgId,
        p.version,
        ...actor(v),
      ),
      project(
        v,
        p.id,
        next ? p.events[p.events.length - 1] : p.events[i - 1],
        "scan_voids",
        id,
      ),
    ]);
    return added.meta.changes
      ? success("Scan voided. The original stays in staff history.", {
          id: p.id,
        })
      : stale();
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
      !validTracking(tracking) ||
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
      "SELECT status,owner,assignee,resolution,version FROM issues WHERE id=? AND org_id=?",
      id,
      v.orgId,
    ).first<{
      status: string;
      owner: string | null;
      assignee: string | null;
      resolution: string | null;
      version: number;
    }>();
    if (!c) return fail("Issue not found.");
    if ((action === "reopen") !== (c.status === "Resolved"))
      return fail(
        "The issue status changed. Refresh to check the latest update.",
      );
    const target =
      action === "assign"
        ? await q(
            "SELECT id,name FROM staff WHERE id=? AND org_id=? AND role IN ('admin','support')",
            field(f, "assignee") || v.id,
            v.orgId,
          ).first<{ id: string; name: string }>()
        : null;
    if (action === "assign" && !target)
      return fail("Choose an active support team member.");
    const status =
      action === "resolve"
        ? "Resolved"
        : action === "reopen"
          ? "Open"
          : action === "assign"
            ? "Investigating"
            : c.status;
    const owner =
      action === "assign"
        ? target!.name
        : action === "resolve"
          ? (c.owner ?? v.name)
          : c.owner;
    const event = uid(),
      now = Date.now();
    const [added] = await db.batch([
      q(
        `INSERT INTO issue_activity (id,org_id,issue_id,actor_id,note,created_at,version,request_id)
       SELECT ?,org_id,id,?,?,?,version+1,? FROM issues WHERE id=? AND org_id=? AND version=? AND ${guard}
       AND (? IS NULL OR EXISTS(SELECT 1 FROM staff WHERE id=? AND org_id=? AND role IN ('admin','support')))
       ON CONFLICT(org_id,request_id) DO NOTHING`,
        event,
        v.id,
        action + ": " + (target ? target.name + " " : "") + note,
        now,
        key,
        id,
        v.orgId,
        c.version,
        ...actor(v),
        target?.id ?? null,
        target?.id ?? null,
        v.orgId,
      ),
      q(
        `UPDATE issues SET status=?,owner=?,assignee=?,resolved_at=?,resolution=?,version=version+1
       WHERE id=? AND org_id=? AND EXISTS(SELECT 1 FROM issue_activity WHERE id=?)`,
        status,
        owner,
        target?.id ?? c.assignee ?? (action === "resolve" ? v.id : null),
        action === "resolve" ? now : null,
        action === "resolve" ? note : action === "reopen" ? null : c.resolution,
        id,
        v.orgId,
        event,
      ),
    ]);
    return added.meta.changes ? success("Case updated.") : stale();
  }
  return { lookup, register, scan, voidScan, open, update };
}
