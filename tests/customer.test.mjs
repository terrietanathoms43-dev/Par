import { test } from "node:test";
import assert from "node:assert/strict";
import { lookupParcel, canSave, normalize } from "../tracking/customer.ts";
const tracking = "PQ-" + "F".repeat(24);
const event = { facility: "test-depot", createdAt: 1, status: "Picked up" };
const record = {
  tracking,
  facility: event.facility,
  updatedAt: 1,
  status: event.status,
  timeline: [event],
};
const signal = new AbortController().signal;
test("a matching successful lookup can be saved and later progress is read fresh", async (t) => {
  const fetcher = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "/api/track");
    assert.equal(init.credentials, "omit");
    assert.equal(init.cache, "no-store");
    assert.deepEqual(JSON.parse(init.body), { tracking });
    return Response.json({ result: record });
  });
  const code = " " + tracking.toLowerCase() + " ";
  assert.equal(normalize(code), tracking);
  const found = await lookupParcel(code, signal);
  assert.ok(canSave(code, found));
  assert.equal(found.status, "Picked up");
  fetcher.mock.mockImplementationOnce(async () =>
    Response.json({
      result: {
        ...record,
        updatedAt: 2,
        status: "In transit",
        timeline: [{ ...event, createdAt: 2, status: "In transit" }, event],
      },
    }),
  );
  const updated = await lookupParcel(code, signal);
  assert.equal(updated.status, "In transit");
  assert.equal(updated.timeline.length, 2);
});
test("invalid, missing, mismatched, throttled and failed lookups cannot be saved", async (t) => {
  const fetcher = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ result: null }, { status: 404 }),
  );
  assert.equal(await lookupParcel("PQ-", signal), null);
  assert.equal(fetcher.mock.callCount(), 0);
  assert.equal(await lookupParcel(tracking, signal), null);
  for (const response of [
    Response.json({ result: { ...record, tracking: "PQ-" + "D".repeat(24) } }),
    Response.json({ result: { ...record, timeline: [] } }),
    new Response("unavailable", { status: 503 }),
    new Response(null, { status: 429 }),
  ]) {
    fetcher.mock.mockImplementationOnce(async () => response);
    const result = await lookupParcel(tracking, signal);
    assert.equal(canSave(tracking, result), false);
    assert.equal(result, response.status === 429 ? "limited" : "error");
  }
  assert.equal(canSave(tracking, null), false);
});

test("a legacy gateway response still loads while Worker and portal versions differ", async (t) => {
  const old = {
    ...record,
    status: "Received",
    timeline: [{ ...event, status: "Received" }],
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ result: old }),
  );
  const view = await lookupParcel(tracking, signal);
  assert.equal(view.status, "Picked up");
  assert.equal(view.timeline[0].status, "Picked up");
});

test("unknown and inconsistent timeline events cannot replace a verified status", async (t) => {
  const responses = [
    { ...record, timeline: [{ ...event, status: "unknown" }] },
    { ...record, timeline: [{ ...event, status: "Delivered" }] },
    { ...record, timeline: [event, { ...event, createdAt: 2 }] },
    { ...record, eta: "2026-02-31" },
    {
      ...record,
      internal: "staff-only",
      timeline: [{ ...event, note: "staff-only", reason: "staff-only" }],
    },
  ];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ result: responses.shift() }),
  );
  for (let i = 0; i < 4; i++)
    assert.equal(await lookupParcel(tracking, signal), "error");
  const valid = await lookupParcel(tracking, signal);
  assert.equal(valid.status, "Picked up");
  assert.doesNotMatch(JSON.stringify(valid), /staff-only/);
});
