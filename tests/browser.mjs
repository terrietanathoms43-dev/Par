import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Miniflare } from "miniflare";

const unique = crypto.randomUUID(),
  email = unique + "@example.invalid";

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
    PARCELIQ_STAFF_OWNER_ID: unique,
    PARCELIQ_STANDALONE: "1",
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
import { chromium } from "playwright-core";
const db = await mf.getD1Database("DB");
for (const { tag } of JSON.parse(readFileSync("drizzle/meta/_journal.json"))
  .entries) {
  for (const sql of readFileSync("drizzle/" + tag + ".sql", "utf8").split(
    "--> statement-breakpoint",
  ))
    if (sql.trim()) await db.prepare(sql).run();
}
const base = (await mf.ready).origin;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
async function staticAssets(p) {
  await p.route("**/*", (r) => {
    const path = new URL(r.request().url()).pathname;
    return /\.(js|css|woff2|webp)$/.test(path)
      ? r.fulfill({ path: "dist/client" + decodeURIComponent(path) })
      : r.continue();
  });
}
const page = await browser.newPage({ viewport: { width: 360, height: 790 } });
await staticAssets(page);
page.setDefaultTimeout(10000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.log("pageerror", e.message.slice(0, 190));
});
page.on("response", (r) => {
  if (r.status() >= 400) console.log(r.status(), r.url().slice(0, 92));
});

const fill = async (values) => {
  for (const [key, value] of Object.entries(values))
    await page.locator(':is(input,textarea)[name="' + key + '"]').fill(value);
};
const submit = (label) =>
  page.getByRole("button", { name: label, exact: true }).click();
const show = async (label) => {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  assert.ok(fits, "Page overflows during " + label);
  console.log("PASS", label);
};
try {
  await page.goto(base + "/staff/sign-in", { waitUntil: "networkidle" });
  await fill({ email, password: unique });
  await submit("Sign in with email");
  await page.waitForURL(base + "/staff");
  await show("Login");
  await page.getByRole("link", { name: "Register parcel" }).click();
  await page.locator("input[name=sender]").waitFor();
  await show("Register form");
  const parcel = {
    description: "Private reference",
    sender: "Private sender",
    recipient: "Private recipient",
    address: "Private address",
    region: "St. Mary",
    eta: "2030-10-20",
    destination: "Port Maria",
    facility: "Kingston 123",
  };
  await fill(parcel);
  await submit("Register parcel");
  await page.locator(".feedback.error").waitFor();
  for (const [key, value] of Object.entries(parcel))
    assert.equal(
      await page
        .locator(':is(input,textarea)[name="' + key + '"]')
        .inputValue(),
      value,
    );
  await fill({ facility: "Kingston" });
  await submit("Register parcel");
  await page.locator(".feedback.success").waitFor();
  const number = await page.locator(".feedback .mono").innerText();
  await show("Registered");
  await page.getByRole("link", { name: "Open shipment" }).click();
  await page.getByText("Parcel label", { exact: true }).waitFor();
  await show("Details");
  assert.ok(
    (await page.locator(".label-content a").getAttribute("href")).startsWith(
      "https://par-dusky.vercel.app/?tracking=",
    ),
  );
  await page.emulateMedia({ media: "print" });
  assert.ok(
    await page.getByText("Private address", { exact: true }).isVisible(),
  );
  assert.ok(!(await page.locator(".timeline").isVisible()));
  await page.emulateMedia({ media: "screen" });
  await page.locator("summary").filter({ hasText: "Record a scan" }).click();
  assert.ok(
    await page.locator("input[name=tracking]").evaluate((el) => el.readOnly),
  );
  const scan = async (status, facility = "Port Maria") => {
    await page.locator("select[name=status]").selectOption(status);
    await fill({ facility });
    await submit("Record scan");
    await page
      .locator(".timeline li")
      .first()
      .getByText(status, { exact: true })
      .waitFor();
  };
  await scan("Picked up");
  await scan("In transit");
  await show("Scanned");
  await page.getByText("Correct a scan").click();
  await page.locator("[name=eventId]").selectOption({ index: 1 });
  await fill({ reason: "Private correction" });
  await submit("Void selected scan");
  await page.getByText("Voided · In transit").waitFor();
  await show("Voided");
  await scan("In transit");
  await page.getByRole("link", { name: "Open delivery issue" }).click();
  await page.locator("select[name=type]").selectOption("Delayed");
  await fill({ description: "Private delay" });
  await submit("Open issue");
  await page.getByText("Private delay", { exact: true }).waitFor();
  await show("Case");
  const publicPage = await browser.newPage({
    viewport: { width: 360, height: 790 },
  });
  await staticAssets(publicPage);
  const lookup = async () => {
    await publicPage.goto(base + "/?tracking=" + number, {
      waitUntil: "networkidle",
    });
    const result = await publicPage.locator("body").innerText();
    assert.doesNotMatch(result, /Private/);
    assert.equal(
      await publicPage.evaluate(() => document.documentElement.scrollWidth),
      360,
    );
    return result;
  };
  assert.match(await lookup(), /reviewing a delivery issue/);
  await submit("Save case update");
  await page.locator(".case-card .badge").getByText("Investigating").waitFor();
  await page.locator("select[name=action]").selectOption("resolve");
  await fill({ note: "Private resolution" });
  await submit("Save case update");
  await page.locator(".case-card .badge").getByText("Resolved").waitFor();
  assert.doesNotMatch(await lookup(), /reviewing a delivery issue/);
  await page.locator(".case-card a.mono").click();
  await page.locator("summary").filter({ hasText: "Record a scan" }).click();
  await scan("Out for delivery");
  await scan("Delivered");
  assert.match(await lookup(), /Delivered on/);
  assert.deepEqual(errors, []);
  console.log("Browser journey passed");
} finally {
  await browser.close();
  await mf.dispose();
}
