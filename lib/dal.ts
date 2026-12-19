import { and, desc, eq, count, ne, inArray, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/db";
import { shipments, events, issues, activity, staff } from "@/db/schema";
import { allow, database, type Viewer } from "./viewer";
import { records } from "./records";
import { trackFormat } from "./domain";
const pageNumber = (value?: string) =>
  Math.min(100000, Math.max(1, Number.parseInt(value || "1", 10) || 1));
const one = (s?: string) =>
  typeof s === "string" ? s.trim().slice(0, 120) : "";
const inMovement = [
  "Received",
  "In transit",
  "At facility",
  "Out for delivery",
];
export async function listShipments(
  v: Viewer,
  params: {
    q?: string;
    status?: string;
    facility?: string;
    page?: string;
  } = {},
  size = 30,
) {
  const db = getDb(),
    page = pageNumber(params.page),
    q = one(params.q).toLowerCase();
  const status = one(params.status),
    facility = one(params.facility);
  const where = and(
    eq(shipments.orgId, v.orgId),
    q
      ? sql`(instr(lower(${shipments.tracking}),${q})>0 OR instr(lower(${shipments.destination}),${q})>0 OR instr(lower(${shipments.description}),${q})>0)`
      : undefined,
    status === "movement"
      ? inArray(shipments.status, inMovement)
      : status
        ? eq(shipments.status, status)
        : undefined,
    facility ? eq(shipments.facility, facility) : undefined,
  );
  const [rows, [summary]] = await Promise.all([
    db
      .select()
      .from(shipments)
      .where(where)
      .orderBy(desc(shipments.updatedAt), desc(shipments.id))
      .limit(size)
      .offset((page - 1) * size),
    db.select({ total: count() }).from(shipments).where(where),
  ]);
  return {
    rows,
    page,
    total: summary.total,
    pages: Math.ceil(summary.total / size),
  };
}
export async function facilities(v: Viewer) {
  const rows = await getDb()
    .selectDistinct({ name: shipments.facility })
    .from(shipments)
    .where(eq(shipments.orgId, v.orgId))
    .orderBy(shipments.facility);
  return rows.map((r) => r.name);
}
export async function breakdown(v: Viewer) {
  const rows = await getDb()
    .select({ status: shipments.status, n: count() })
    .from(shipments)
    .where(eq(shipments.orgId, v.orgId))
    .groupBy(shipments.status);
  return (names: string[]) =>
    rows.reduce((n, row) => n + (names.includes(row.status) ? row.n : 0), 0);
}
export async function shipmentDetail(v: Viewer, id: string) {
  const db = getDb();
  const [parcel] = await db
    .select()
    .from(shipments)
    .where(and(eq(shipments.orgId, v.orgId), eq(shipments.id, id)));
  if (!parcel) return null;
  const timeline = await db
    .select()
    .from(events)
    .where(and(eq(events.orgId, v.orgId), eq(events.shipmentId, id)))
    .orderBy(desc(events.version));
  return { parcel, timeline };
}
export async function listIssues(
  v: Viewer,
  params: { case?: string; status?: string; page?: string } = {},
  size = 12,
) {
  const db = getDb(),
    page = pageNumber(params.page),
    status = one(params.status),
    id = one(params.case);
  const where = and(
    eq(issues.orgId, v.orgId),
    id
      ? eq(issues.id, id)
      : status === "unresolved"
        ? ne(issues.status, "Resolved")
        : status
          ? eq(issues.status, status)
          : undefined,
  );
  const [rows, [summary]] = await Promise.all([
    db
      .select({ issue: issues, tracking: shipments.tracking })
      .from(issues)
      .innerJoin(
        shipments,
        and(
          eq(issues.shipmentId, shipments.id),
          eq(issues.orgId, shipments.orgId),
        ),
      )
      .where(where)
      .orderBy(desc(issues.createdAt), desc(issues.id))
      .limit(size)
      .offset((page - 1) * size),
    db.select({ total: count() }).from(issues).where(where),
  ]);
  return {
    rows,
    total: summary.total,
    page,
    pages: Math.ceil(summary.total / size),
  };
}
export async function issueHistory(v: Viewer, id: string) {
  return getDb()
    .select({
      id: activity.id,
      note: activity.note,
      author: staff.name,
      at: activity.createdAt,
    })
    .from(activity)
    .innerJoin(
      staff,
      and(eq(activity.actorId, staff.id), eq(activity.orgId, staff.orgId)),
    )
    .where(and(eq(activity.orgId, v.orgId), eq(activity.issueId, id)))
    .orderBy(desc(activity.version));
}
export async function publicTrack(input: string) {
  const code = input.trim().toUpperCase();
  if (!trackFormat.test(code)) return null;
  const h = await headers();
  if (!(await allow("lookup", h.get("cf-connecting-ip") || "shared", 80)))
    return "limited" as const;
  return records(database()).lookup(code);
}
