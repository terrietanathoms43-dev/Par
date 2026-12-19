import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { records, org } from "../lib/records.ts";
import { trackFormat } from "../lib/domain.ts";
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
  assert.match(p.tracking, trackFormat);
  const again = await api.register(ops, request);
  assert.equal(again.id, p.id);
  const r = await api.lookup(p.tracking.toLowerCase());
  assert.equal(r.timeline.length, 1);
  assert.deepEqual(Object.keys(r).sort(), [
    "facility",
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
    (await api.scan(support, newScan(p.tracking, "Received"))).ok,
    false,
  );
  assert.equal(
    (await api.scan(ops, newScan(p.tracking, "Delivered"))).ok,
    false,
  );
  const states = [
    "Received",
    "In transit",
    "At facility",
    "Out for delivery",
    "Delivered",
  ];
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
    ["Registered", ...states].reverse(),
  );
  assert.equal(JSON.stringify(r).includes("private"), false);
});
test("a repeated scan from two devices creates one event", async () => {
  const p = await api.register(ops, fields());
  const results = await Promise.all([
    api.scan(ops, newScan(p.tracking, "Received")),
    api.scan(owner, newScan(p.tracking, "Received")),
  ]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await api.lookup(p.tracking)).timeline.length, 2);
});
test("exceptions need a reason and open an auditable issue", async () => {
  const p = await api.register(ops, fields());
  const f = newScan(p.tracking, "Exception");
  f.delete("note");
  assert.equal((await api.scan(ops, f)).ok, false);
  assert.ok((await api.scan(ops, newScan(p.tracking, "Exception"))).ok);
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
    type: "Delay",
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
test("revocation prevents a stale session writing", async () => {
  const p = await api.register(ops, fields());
  await db
    .prepare("UPDATE staff SET role='disabled' WHERE id=?")
    .bind(ops.id)
    .run();
  assert.equal((await api.register(ops, fields())).ok, false);
  assert.equal(
    (await api.scan(ops, newScan(p.tracking, "Received"))).ok,
    false,
  );
  assert.equal((await api.lookup(p.tracking)).status, "Registered");
});
