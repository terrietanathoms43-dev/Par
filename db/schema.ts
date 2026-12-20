import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
const id = () => text("id").primaryKey();
const org = () => text("org_id").notNull();
const created = () => integer("created_at").notNull();
export const staff = sqliteTable(
  "staff",
  {
    id: id(),
    orgId: org(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    role: text("role", {
      enum: ["pending", "admin", "operations", "support", "disabled"],
    }).notNull(),
    ownerKey: text("owner_key").unique(),
    createdAt: created(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("staff_org").on(t.orgId, t.role)],
);
export const shipments = sqliteTable(
  "shipments",
  {
    id: id(),
    orgId: org(),
    tracking: text("tracking").notNull().unique(),
    description: text("description").notNull(),
    sender: text("sender"),
    recipient: text("recipient"),
    origin: text("origin"),
    region: text("region"),
    address: text("address"),
    eta: text("eta"),
    destination: text("destination").notNull(),
    facility: text("facility").notNull(),
    status: text("status").notNull(),
    createdAt: created(),
    updatedAt: integer("updated_at").notNull(),
    requestId: text("request_id").notNull(),
    version: integer("version").notNull().default(0),
  },
  (t) => [
    index("by_status").on(t.orgId, t.status),
    index("by_updated").on(t.orgId, t.updatedAt),
    uniqueIndex("register_once").on(t.orgId, t.requestId),
  ],
);
export const events = sqliteTable(
  "scan_events",
  {
    id: id(),
    orgId: org(),
    shipmentId: text("shipment_id")
      .notNull()
      .references(() => shipments.id),
    status: text("status").notNull(),
    facility: text("facility").notNull(),
    note: text("note").notNull(),
    occurredAt: integer("occurred_at"),
    actorId: text("actor_id")
      .notNull()
      .references(() => staff.id),
    requestId: text("request_id").notNull(),
    createdAt: created(),
    version: integer("version").notNull(),
  },
  (t) => [
    uniqueIndex("scan_once").on(t.orgId, t.requestId),
    uniqueIndex("parcel_version").on(t.shipmentId, t.version),
  ],
);
export const issues = sqliteTable(
  "issues",
  {
    id: id(),
    orgId: org(),
    shipmentId: text("shipment_id")
      .notNull()
      .references(() => shipments.id),
    type: text("type").notNull(),
    priority: text("priority").notNull(),
    description: text("description").notNull(),
    assignee: text("assignee").references(() => staff.id),
    resolvedAt: integer("resolved_at"),
    source: text("source").notNull().default("manual"),
    owner: text("owner"),
    resolution: text("resolution"),
    status: text("status").notNull(),
    createdAt: created(),
    version: integer("version").notNull().default(0),
    requestId: text("request_id").notNull(),
  },
  (t) => [
    index("case_queue").on(t.orgId, t.status, t.createdAt),
    index("shipment_cases").on(t.shipmentId, t.status),
    uniqueIndex("case_once").on(t.orgId, t.requestId),
  ],
);
export const activity = sqliteTable(
  "issue_activity",
  {
    id: id(),
    orgId: org(),
    issueId: text("issue_id")
      .notNull()
      .references(() => issues.id),
    actorId: text("actor_id")
      .notNull()
      .references(() => staff.id),
    note: text("note").notNull(),
    createdAt: created(),
    version: integer("version").notNull(),
    requestId: text("request_id").notNull(),
  },
  (t) => [
    uniqueIndex("case_version").on(t.issueId, t.version),
    uniqueIndex("action_once").on(t.orgId, t.requestId),
  ],
);
export const accessLog = sqliteTable("access_log", {
  id: id(),
  orgId: org(),
  actorId: text("actor_id")
    .notNull()
    .references(() => staff.id),
  staffId: text("staff_id")
    .notNull()
    .references(() => staff.id),
  role: text("role").notNull(),
  createdAt: created(),
});
export const limits = sqliteTable(
  "request_limits",
  {
    id: id(),
    count: integer("count").notNull(),
    expires: integer("expires").notNull(),
  },
  (t) => [index("expired").on(t.expires)],
);

export const voids = sqliteTable(
  "scan_voids",
  {
    id: id(),
    orgId: org(),
    eventId: text("event_id")
      .notNull()
      .unique()
      .references(() => events.id),
    actorId: text("actor_id")
      .notNull()
      .references(() => staff.id),
    reason: text("reason").notNull(),
    createdAt: created(),
    requestId: text("request_id").notNull(),
  },
  (t) => [uniqueIndex("void_once").on(t.orgId, t.requestId)],
);

export const staffSessions = sqliteTable(
  "staff_sessions",
  {
    id: id(),
    staffId: text("staff_id")
      .notNull()
      .references(() => staff.id),
    expires: integer("expires").notNull(),
  },
  (t) => [index("session_expiry").on(t.expires)],
);
