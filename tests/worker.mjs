import { encodeReply } from "react-server-dom-webpack/client.node";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import track from "../tracking/api/track.mjs";
import { records, org } from "../lib/records.ts";
const unique = crypto.randomUUID(),
  email = unique + "@example.invalid";
const admin = { id: unique, orgId: org, name: "test-owner", role: "admin" };
const headers = {
  "oai-authenticated-user-id": unique,
  "oai-authenticated-user-email": email,
};
const mf = new Miniflare({
  modulesRoot: "dist/server",
  modules: [
    "index.js",
    ...readdirSync("dist/server", { recursive: true }).filter(
      (p) => p !== "index.js" && p.endsWith(".js"),
    ),
  ].map((p) => ({ type: "ESModule", path: "dist/server/" + p })),
  modulesRules: [{ type: "ESModule", include: ["**/*.js", "**/*.mjs"] }],
  compatibilityDate: "2026-05-15",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  cf: false,
  bindings: {
    PARCELIQ_OWNER_EMAIL: email,
    PARCELIQ_STAFF_URL: "https://isolatedtest.supabase.co",
    PARCELIQ_STAFF_PUBLISHABLE_KEY: "sb_publishable_test",
  },
  outboundService: async (request) => {
    const url = new URL(request.url);
    assert.equal(url.hostname, "isolatedtest.supabase.co");
    if (url.pathname === "/auth/v1/logout")
      return new Response(null, { status: 204 });
    assert.equal(url.pathname, "/auth/v1/token");
    const data = await request.json();
    if (data.password !== unique)
      return Response.json(
        { message: "Invalid login credentials" },
        { status: 400 },
      );
    return Response.json({
      access_token: "test-access",
      refresh_token: "test-refresh",
      token_type: "bearer",
      expires_in: 3600,
      user: { id: unique, email, email_confirmed_at: new Date().toISOString() },
    });
  },
});
let db;
const get = async (path, h = {}) => {
  const response = await mf.dispatchFetch("https://unit.test" + path, {
    headers: h,
    redirect: "manual",
  });
  const body = await response.text();
  return {
    status: response.status,
    body,
    location: response.headers.get("location"),
    cache: response.headers.get("cache-control"),
  };
};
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
});
after(async () => {
  await mf.dispose();
});
test("worker serves public homepage and does not expose staff routes", async () => {
  const home = await get("/");
  assert.equal(home.status, 200);
  assert.ok(home.body.includes("Enter your tracking number"));
  assert.doesNotMatch(home.body, /PQ-DEMO|Try a sample shipment/);
  const signIn = await get("/staff/sign-in");
  assert.ok(signIn.body.includes("Continue with ChatGPT"));
  for (const route of [
    "/staff",
    "/staff/shipments",
    "/staff/scan",
    "/staff/issues",
    "/staff/team",
  ]) {
    const res = await get(route);
    assert.ok(
      res.location?.endsWith("/staff/sign-in") ||
        (res.body.includes("NEXT_REDIRECT") &&
          res.body.includes("/staff/sign-in")),
      route + " " + res.status + " " + res.location,
    );
    assert.ok(!res.body.includes("Register parcel"));
  }
});
test("only the configured owner can activate a workspace", async () => {
  const ownerScreen = await get("/staff/sign-in", headers);
  assert.ok(ownerScreen.body.includes("Activate workspace"));
  const unauthorized = await get("/staff/sign-in", {
    ...headers,
    "oai-authenticated-user-email": "unapproved@example.invalid",
  });
  assert.ok(unauthorized.body.includes("Request staff access"));
  assert.ok(!unauthorized.body.includes("Activate workspace"));
  assert.equal(
    (await db.prepare("SELECT count(*) AS n FROM staff").first()).n,
    0,
  );
});
test("the server renders an empty owner dashboard, staff forms and actual lookup history with private fields excluded", async () => {
  await db
    .prepare(
      "INSERT INTO staff(id,org_id,name,email,role,owner_key,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
    )
    .bind(unique, org, admin.name, email, admin.role, org, 1, 1)
    .run();
  const empty = await get("/staff", headers);
  assert.ok(empty.body.includes("No shipments yet."));
  assert.equal(empty.cache, "private, no-store");
  const f = new FormData();
  Object.entries({
    requestId: crypto.randomUUID(),
    description: "private-contents",
    destination: "private-destination",
    sender: "private-sender",
    recipient: "private-recipient",
    region: "private-region",
    address: "private-address",
    eta: "2030-05-01",
    facility: "public-depot",
  }).forEach(([k, v]) => f.set(k, v));
  const p = await records(db).register(admin, f);
  for (const [route, expected] of [
    ["/staff", p.tracking],
    ["/staff/shipments?new=1", "Parcel description"],
    ["/staff/shipments/" + p.id, "Parcel label"],
    ["/staff/issues?new=1", "Issue type"],
    ["/staff/scan", "New milestone"],
    ["/staff/team", "Staff access"],
  ]) {
    const res = await get(route, headers);
    assert.ok(
      res.body.includes(expected),
      route + " " + res.status + " " + res.location,
    );
  }
  const tracked = await get("/?tracking=" + p.tracking);
  assert.ok(tracked.body.includes("public-depot"));
  assert.ok(tracked.body.includes("Shipment history"));
  assert.doesNotMatch(
    tracked.body,
    /private-contents|private-destination|test-owner|example.invalid/,
  );
  const unknown = await get("/?tracking=PQ-" + "F".repeat(24));
  assert.ok(unknown.body.includes("Parcel not found"));
});
test("customer API sends only the public timeline for an exact tracking number", async () => {
  const { tracking } = await db
    .prepare("SELECT tracking FROM shipments LIMIT 1")
    .first();
  const query = (code) =>
    mf.dispatchFetch("https://unit.test/api/tracking", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tracking: code }),
    });
  const response = await query(tracking);
  assert.equal(response.status, 200);
  const { result } = await response.json();
  assert.equal(result.tracking, tracking);
  assert.equal(result.timeline[0].facility, "public-depot");
  assert.doesNotMatch(
    JSON.stringify(result),
    /private-|example.invalid|test-owner/,
  );
  assert.equal((await query("")).status, 400);
  assert.equal((await query("PQ-" + "A".repeat(24))).status, 404);
});

test("customer gateway retrieves an isolated shipment without forwarding staff identity", async (t) => {
  const { tracking } = await db
    .prepare("SELECT tracking FROM shipments LIMIT 1")
    .first();
  const original = process.env.PARCELIQ_SITE_API_TOKEN;
  t.after(() => {
    if (original === undefined) delete process.env.PARCELIQ_SITE_API_TOKEN;
    else process.env.PARCELIQ_SITE_API_TOKEN = original;
  });
  const token = crypto.randomUUID();
  const upstream = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(
      url,
      "https://parceliq.terrietanathoms43.chatgpt.site/api/tracking",
    );
    assert.equal(init.redirect, "error");
    assert.deepEqual(init.headers, {
      "Content-Type": "application/json",
      "OAI-Sites-Authorization": "Bearer " + token,
    });
    // Dispatch only to this test's ephemeral Worker and D1 instance.
    return mf.dispatchFetch("https://unit.test/api/tracking", {
      method: init.method,
      headers: init.headers,
      body: init.body,
    });
  });
  const lookup = async (code) => {
    const response = {
      headers: new Headers(),
      setHeader(name, value) {
        this.headers.set(name, value);
      },
      status(status) {
        this.code = status;
        return this;
      },
      json(data) {
        this.data = data;
      },
    };
    await track(
      { method: "POST", headers, body: { tracking: code } },
      response,
    );
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    return response;
  };
  delete process.env.PARCELIQ_SITE_API_TOKEN;
  assert.equal((await lookup(tracking)).code, 503);
  process.env.PARCELIQ_SITE_API_TOKEN = token;
  assert.equal((await lookup("incomplete")).code, 400);
  assert.equal(upstream.mock.callCount(), 0);
  const found = await lookup(" " + tracking.toLowerCase() + " ");
  assert.equal(found.code, 200);
  assert.equal(found.data.result.tracking, tracking);
  assert.equal(found.data.result.timeline[0].facility, "public-depot");
  assert.doesNotMatch(
    JSON.stringify(found.data),
    /private-|example.invalid|test-owner/,
  );
  assert.equal((await lookup("PQ-" + "A".repeat(24))).code, 404);
  upstream.mock.mockImplementationOnce(
    async () => new Response(null, { status: 429 }),
  );
  assert.equal((await lookup(tracking)).code, 429);
  upstream.mock.mockImplementationOnce(
    async () => new Response("<html>Sign in</html>"),
  );
  assert.equal((await lookup(tracking)).code, 502);
});

test("staff correction history and private issues flow through to a safe public result", async () => {
  const api = records(db),
    p = await db.prepare("SELECT id,tracking FROM shipments LIMIT 1").first();
  const form = (o) => {
    const f = new FormData();
    for (const [k, value] of Object.entries({
      tracking: p.tracking,
      requestId: crypto.randomUUID(),
      ...o,
    }))
      f.set(k, value);
    return f;
  };
  assert.ok(
    (await api.scan(admin, form({ status: "Picked up", facility: "Kingston" })))
      .ok,
  );
  assert.ok(
    (
      await api.open(
        admin,
        form({
          type: "Delayed",
          description: "private-issue",
          priority: "High",
        }),
      )
    ).ok,
  );
  const issue = await db
    .prepare("SELECT id FROM issues WHERE shipment_id=?")
    .bind(p.id)
    .first();
  assert.ok(
    (
      await api.update(
        admin,
        form({ id: issue.id, action: "assign", assignee: admin.id }),
      )
    ).ok,
  );
  const queue = await get(
    "/staff/issues?category=Delayed&priority=High&status=Investigating&assignee=" +
      admin.id,
    headers,
  );
  assert.match(queue.body, /private-issue/);
  assert.doesNotMatch(
    (await get("/staff/issues?priority=Low", headers)).body,
    /private-issue/,
  );
  assert.match(
    (await get("/staff/issues?case=" + issue.id, headers)).body,
    /Parcel timeline/,
  );
  const scan = await db
    .prepare("SELECT id FROM scan_events WHERE shipment_id=? AND version=1")
    .bind(p.id)
    .first();
  assert.ok(
    (
      await api.voidScan(
        admin,
        form({ eventId: scan.id, reason: "private-correction" }),
      )
    ).ok,
  );
  const detail = await get("/staff/shipments/" + p.id, headers);
  assert.match(detail.body, /private-correction/);
  assert.match(detail.body, /Investigating/);
  const publicView = await get("/?tracking=" + p.tracking);
  assert.match(publicView.body, /reviewing a delivery issue/);
  assert.match(publicView.body, /Estimated delivery/);
  assert.doesNotMatch(publicView.body, /Kingston|private-|test-owner/);
  assert.ok(
    (
      await api.update(
        admin,
        form({ id: issue.id, action: "resolve", note: "private-resolution" }),
      )
    ).ok,
  );
  for (const status of [
    "Picked up",
    "In transit",
    "Out for delivery",
    "Delivered",
  ])
    assert.ok(
      (await api.scan(admin, form({ status, facility: "Kingston" }))).ok,
    );
  const delivered = await get("/?tracking=" + p.tracking);
  assert.match(delivered.body, /Delivered on/);
  assert.doesNotMatch(delivered.body, /reviewing a delivery issue|private-/);
});

test("email login needs independent approval even with owner email, and logout revokes access", async () => {
  const post = async (path, action, fields = {}, cookie = "") => {
    const page = await get(path, { cookie });
    const name = Array.from(
      page.body.matchAll(/name="\$ACTION_ID_([^"]+)"/g),
      (m) => m[1],
    ).find((x) => x.endsWith("#" + action));
    assert.ok(name, action + " form missing");
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.set(k, v);
    const form = new Response(await encodeReply([body]));
    return mf.dispatchFetch("https://unit.test" + path, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": form.headers.get("content-type"),
        "x-rsc-action": name,
        origin: (await mf.ready).origin,
        cookie,
      },
      body: await form.arrayBuffer(),
    });
  };
  const bad = await post("/staff/sign-in", "passwordLogin", {
    email,
    password: "invalid",
  });
  assert.match(bad.headers.get("x-action-redirect"), /failed=1/);
  const login = await post("/staff/sign-in", "passwordLogin", {
    email,
    password: unique,
  });
  assert.equal(login.headers.get("x-action-redirect"), "/staff/sign-in");
  const cookie = login.headers
    .get("set-cookie")
    ?.match(/__Host-parceliq=[a-f0-9-]{72}/)?.[0];
  assert.ok(cookie, login.status + " " + login.headers.get("location"));
  assert.match(
    (await get("/staff/sign-in", { cookie })).body,
    /waiting for administrator approval/,
  );
  assert.ok(
    !(await get("/staff", { cookie })).body.includes("Register parcel"),
  );
  await db
    .prepare("UPDATE staff SET role='operations' WHERE id=?")
    .bind("sb:" + unique)
    .run();
  assert.match((await get("/staff", { cookie })).body, /Register parcel/);
  await post("/staff", "logoutPassword", {}, cookie);
  assert.ok(
    !(await get("/staff", { cookie })).body.includes("Register parcel"),
  );
});
