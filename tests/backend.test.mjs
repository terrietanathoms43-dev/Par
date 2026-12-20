import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { records, org } from "../lib/records.ts";
import { validTracking, canTransition, statuses } from "../lib/domain.ts";
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch(){return new Response()}}",
  d1Databases: ["DB"],
  cf: false,
  compatibilityDate: "2026-05-15",
});
const ops = {
  id: crypto.randomUUID(),
  orgId: org,
  role: "operations",
  name: "ops",
};
const owner = {
  id: crypto.randomUUID(),
  orgId: org,
  role: "admin",
  name: "owner",
};
const support = {
  id: crypto.randomUUID(),
  orgId: org,
  role: "support",
  name: "support",
};
const pending = {
  id: crypto.randomUUID(),
  orgId: org,
  role: "pending",
  name: "pending",
};
let db, api;
function form(o) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ requestId: crypto.randomUUID(), ...o }))
    f.append(k, v);
  return f;
}
const fields = () =>
  form({
    description: "private-description",
    destination: "private-destination",
    sender: "private-sender",
    recipient: "private-recipient",
    region: "private-region",
    address: "private-address",
    eta: "2030-05-01",
    facility: "origin",
  });
const newScan = (tracking, status) =>
  form({ tracking, status, facility: "route", note: "private-note" });
before(async () => {
  db = await mf.getD1Database("DB");
  const journal = JSON.parse(
    readFileSync("drizzle/meta/_journal.json", "utf8"),
  );
  for (const { tag } of journal.entries) {
    const sql = readFileSync("drizzle/" + tag + ".sql", "utf8");
    for (const statement of sql.split("--> statement-breakpoint"))
      if (statement.trim()) await db.prepare(statement).run();
  }
  api = records(db);
  for (const v of [ops, owner, support, pending])
    await db
      .prepare(
        "INSERT INTO staff(id,org_id,name,email,role,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
      )
      .bind(v.id, org, v.name, v.id + "@example.invalid", v.role, 1, 1)
      .run();
});
after(async () => {
  await mf.dispose();
});
test("fresh schema is empty and rejects unknown lookups", async () => {
  assert.equal(
    (await db.prepare("SELECT count(*) AS n FROM shipments").first()).n,
    0,
  );
  assert.equal(await api.lookup("PQ-" + "A".repeat(24)), null);
  assert.equal(await api.lookup(""), null);
});
test("only authorized, active accounts can register", async () => {
  for (const viewer of [
    support,
    pending,
    { ...ops, orgId: "outside" },
    { ...support, role: "admin" },
  ])
    assert.equal((await api.register(viewer, fields())).ok, false);
  assert.equal((await api.register(owner, form({}))).ok, false);
});
test("registration is idempotent and lookup includes only public fields", async () => {
  const request = fields();
  const p = await api.register(ops, request);
  assert.ok(p.ok);
  assert.ok(validTracking(p.tracking));
  assert.match(p.tracking, /^PIQ[2-9A-HJ-NP-Z]{11}$/);
  const again = await api.register(ops, request);
  assert.equal(again.id, p.id);
  const r = await api.lookup(p.tracking.toLowerCase());
  assert.equal(r.timeline.length, 1);
  assert.deepEqual(Object.keys(r).sort(), [
    "eta",
    "facility",
    "needsAttention",
    "status",
    "timeline",
    "tracking",
    "updatedAt",
  ]);
  assert.deepEqual(Object.keys(r.timeline[0]).sort(), [
    "createdAt",
    "facility",
    "status",
  ]);
});
test("delivery lifecycle, role separation, retries and immutable terminal status", async () => {
  const p = await api.register(owner, fields());
  assert.equal(
    (await api.scan(support, newScan(p.tracking, "Picked up"))).ok,
    false,
  );
  assert.equal(
    (await api.scan(ops, newScan(p.tracking, "Delivered"))).ok,
    false,
  );
  const states = ["Picked up", "In transit", "Out for delivery", "Delivered"];
  for (const status of states) {
    const f = newScan(p.tracking, status);
    assert.ok((await api.scan(ops, f)).ok);
    assert.ok((await api.scan(ops, f)).ok);
  }
  assert.equal(
    (await api.scan(ops, newScan(p.tracking, "Exception"))).ok,
    false,
  );
  const r = await api.lookup(p.tracking);
  assert.deepEqual(
    r.timeline.map((t) => t.status),
    ["Label created", ...states].reverse(),
  );
  assert.equal(JSON.stringify(r).includes("private"), false);
});
test("a repeated scan from two devices creates one event", async () => {
  const p = await api.register(ops, fields());
  const results = await Promise.all([
    api.scan(ops, newScan(p.tracking, "Picked up")),
    api.scan(owner, newScan(p.tracking, "Picked up")),
  ]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await api.lookup(p.tracking)).timeline.length, 2);
});
test("issues stay separate from status and are visible without disclosing private notes", async () => {
  const p = await api.register(ops, fields());
  assert.ok(
    (
      await api.open(
        ops,
        form({
          tracking: p.tracking,
          type: "Delayed",
          priority: "High",
          description: "private-note",
        }),
      )
    ).ok,
  );
  const view = await api.lookup(p.tracking);
  assert.equal(view.status, "Label created");
  assert.equal(view.needsAttention, true);
  assert.equal(view.eta, "2030-05-01");
  assert.doesNotMatch(JSON.stringify(view), /private/);
  const issue = await db
    .prepare("SELECT id,status FROM issues WHERE shipment_id=?")
    .bind(p.id)
    .first();
  assert.equal(issue.status, "Open");
  const id = issue.id;
  assert.equal(
    (await api.update(ops, form({ id, action: "assign" }))).ok,
    false,
  );
  assert.ok((await api.update(support, form({ id, action: "assign" }))).ok);
  assert.equal(
    (await api.update(support, form({ id, action: "resolve" }))).ok,
    false,
  );
  assert.ok(
    (await api.update(support, form({ id, action: "note", note: "internal" })))
      .ok,
  );
  assert.ok(
    (
      await api.update(
        support,
        form({ id, action: "resolve", note: "resolved" }),
      )
    ).ok,
  );
  assert.ok(
    (await api.update(owner, form({ id, action: "reopen", note: "follow-up" })))
      .ok,
  );
  assert.equal(
    (
      await db
        .prepare("SELECT count(*) AS n FROM issue_activity WHERE issue_id=?")
        .bind(id)
        .first()
    ).n,
    5,
  );
  assert.equal(
    JSON.stringify(await api.lookup(p.tracking)).includes("private"),
    false,
  );
});
test("manual issue requests are scoped and retried safely", async () => {
  const p = await api.register(ops, fields());
  const f = form({
    tracking: p.tracking,
    type: "Delayed",
    priority: "Normal",
    description: "internal reason",
  });
  assert.equal((await api.open({ ...support, orgId: "outside" }, f)).ok, false);
  assert.ok((await api.open(support, f)).ok);
  assert.ok((await api.open(support, f)).ok);
  assert.equal(
    (
      await db
        .prepare("SELECT count(*) AS n FROM issues WHERE shipment_id=?")
        .bind(p.id)
        .first()
    ).n,
    1,
  );
});
test("all nine valid transitions and all forbidden pairs", () => {
  const allowed = [
    [0, 1],
    [1, 2],
    [2, 2],
    [2, 3],
    [2, 6],
    [3, 4],
    [3, 5],
    [4, 3],
    [4, 6],
  ];
  assert.deepEqual(statuses, [
    "Label created",
    "Picked up",
    "In transit",
    "Out for delivery",
    "Delivery attempted",
    "Delivered",
    "Returned",
  ]);
  for (const [i, a] of statuses.entries())
    for (const [j, b] of statuses.entries())
      assert.equal(
        canTransition(a, b),
        allowed.some(([x, y]) => x === i && y === j),
        a + " to " + b,
      );
});
test("PIQ check digits reject substitutions and support legacy labels", async () => {
  const { tracking } = await api.register(owner, fields());
  for (let i = 3; i < 14; i++)
    assert.ok(
      !validTracking(
        tracking.slice(0, i) +
          (tracking[i] === "A" ? "B" : "A") +
          tracking.slice(i + 1),
      ),
    );
  assert.ok(validTracking("PQ-" + "A".repeat(24)));
  assert.ok(!validTracking("PIQ" + "O".repeat(11)));
  const incomplete = fields();
  incomplete.delete("sender");
  assert.equal((await api.register(owner, incomplete)).ok, false);
});
test("repeat transit, reject duplicate, retry delivery, correct final scan and return", async () => {
  const { tracking, id } = await api.register(owner, fields());
  const scan = (status, facility = "Kingston") =>
    api.scan(owner, form({ tracking, status, facility }));
  assert.ok((await scan("Picked up")).ok);
  assert.ok((await scan("In transit")).ok);
  assert.match((await scan("In transit", "KINGSTON")).message, /five minutes/);
  assert.ok((await scan("In transit", "St. Mary")).ok);
  for (const [s, city] of [
    ["Out for delivery", "Kingston"],
    ["Delivery attempted", "Kingston"],
    ["Out for delivery", "St. Andrew"],
    ["Delivered", "St. Andrew"],
  ])
    assert.ok((await scan(s, city)).ok);
  const events = (
    await db
      .prepare(
        "SELECT id,status FROM scan_events WHERE shipment_id=? ORDER BY version DESC",
      )
      .bind(id)
      .all()
  ).results;
  const correction = (actor, i, reason = "Wrong scan") =>
    api.voidScan(actor, form({ tracking, eventId: events[i].id, reason }));
  assert.equal((await correction(owner, 0, "")).ok, false);
  assert.equal((await correction(support, 0)).ok, false);
  assert.equal((await correction(owner, 1)).ok, false);
  assert.equal((await correction(owner, events.length - 1)).ok, false);
  assert.ok((await correction(owner, 0)).ok);
  assert.ok((await correction(owner, 1)).ok);
  const view = await api.lookup(tracking);
  assert.equal(view.status, "Delivery attempted");
  assert.doesNotMatch(JSON.stringify(view), /Delivered|Wrong scan/);
  assert.equal(
    (
      await db
        .prepare("SELECT count(*) n FROM scan_events WHERE shipment_id=?")
        .bind(id)
        .first()
    ).n,
    events.length,
  );
  assert.ok((await scan("Returned")).ok);
  assert.equal((await scan("Picked up")).ok, false);
});
test("late scans are ordered by occurrence, with five minutes inclusive for a new scan", async (t) => {
  const now = Date.UTC(2026, 11, 20, 12);
  t.mock.timers.enable({ apis: ["Date"], now });
  const { tracking } = await api.register(owner, fields());
  t.mock.timers.tick(3600000);
  const scan = (status, time, facility = "Kingston") =>
    api.scan(
      owner,
      form({ tracking, status, facility, occurredAt: "2026-12-20T" + time }),
    );
  assert.ok((await scan("Picked up", "07:01")).ok);
  assert.ok((await scan("In transit", "07:10")).ok);
  assert.ok((await scan("In transit", "07:05")).ok);
  assert.equal((await scan("In transit", "07:06")).ok, false);
  assert.equal((await scan("In transit", "09:00")).ok, false);
  assert.equal((await api.lookup(tracking)).updatedAt, now + 600000);
  assert.ok((await scan("Returned", "07:30")).ok);
});

test("revocation prevents a stale session writing", async () => {
  const p = await api.register(ops, fields());
  await db
    .prepare("UPDATE staff SET role='disabled' WHERE id=?")
    .bind(ops.id)
    .run();
  assert.equal((await api.register(ops, fields())).ok, false);
  assert.equal(
    (await api.scan(ops, newScan(p.tracking, "Picked up"))).ok,
    false,
  );
  assert.equal((await api.lookup(p.tracking)).status, "Label created");
});

test("legacy labels retain scans and derive current state without exposing legacy exception notes", async () => {
  const original = await mf.getD1Database("DB");
  const code = "PQ-" + "B".repeat(24);
  const id = crypto.randomUUID();
  // Original columns only, representing a record created before PIQ.
  await original
    .prepare(
      "INSERT INTO shipments(id,org_id,tracking,description,destination,facility,status,created_at,updated_at,request_id,version) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      id,
      org,
      code,
      "private",
      "private",
      "route",
      "In transit",
      1,
      3,
      crypto.randomUUID(),
      3,
    )
    .run();
  for (const [v, status] of [
    "Registered",
    "Received",
    "At facility",
    "Exception",
  ].entries()) {
    await original
      .prepare(
        "INSERT INTO scan_events(id,org_id,shipment_id,status,facility,note,actor_id,request_id,created_at,version) VALUES(?,?,?,?,?,?,?,?,?,?)",
      )
      .bind(
        crypto.randomUUID(),
        org,
        id,
        status,
        "route",
        "private",
        owner.id,
        crypto.randomUUID(),
        v + 1,
        v,
      )
      .run();
  }
  const view = await api.lookup(code);
  assert.deepEqual(
    view.timeline.map((x) => x.status),
    ["In transit", "Picked up", "Label created"],
  );
  assert.doesNotMatch(JSON.stringify(view), /private|Exception/);
  assert.ok((await api.scan(owner, newScan(code, "Out for delivery"))).ok);
});
