// Browser-only fixtures. All network requests stay in this test process.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { trackingNumber } from "../lib/number.mjs";
const portal = "https://parcel.test";
const issuer = "https://fixture.supabase.co";
const js = (
  await build({
    entryPoints: ["tracking/main.tsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    format: "iife",
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      "process.env.PARCELIQ_SUPABASE_URL": JSON.stringify(issuer),
      "process.env.PARCELIQ_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
        "sb_publishable_test",
      ),
    },
    alias: {
      "next/link": resolve("tracking/link.tsx"),
      "next/image": resolve("tracking/photo.tsx"),
      "@": resolve("."),
    },
  })
).outputFiles[0].text;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const code = trackingNumber();
const user = { id: crypto.randomUUID(), email: "test@example.invalid" };
const session = {
  user,
  access_token: "fixture",
  refresh_token: "fixture",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
};
const secondPage = Promise.withResolvers();
const errors = [];
let saved = [],
  failed = false,
  status = "In transit";
async function customer(signedIn) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 790 },
    timezoneId: "Asia/Tokyo",
    storageState: {
      cookies: [],
      origins: signedIn
        ? [
            {
              origin: portal,
              localStorage: [
                {
                  name: "sb-fixture-auth-token",
                  value: JSON.stringify(session),
                },
              ],
            },
          ]
        : [],
    },
  });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      method = request.method();
    if (url.origin === portal) {
      if (url.pathname === "/tracking.js")
        return route.fulfill({ contentType: "text/javascript", body: js });
      if (url.pathname === "/")
        return route.fulfill({ path: "tracking/index.html" });
      if (url.pathname === "/api/track") {
        if (failed)
          return route.fulfill({ status: 502, json: { error: "Unavailable" } });
        const tracking = request.postDataJSON().tracking;
        const event = {
          status,
          facility: "Kingston",
          createdAt: Date.UTC(2026, 11, 20, 3),
        };
        return route.fulfill({
          json: {
            result: {
              tracking,
              status,
              updatedAt: event.createdAt,
              facility: event.facility,
              timeline: [event],
            },
          },
        });
      }
      if (["/refinement.css", "/globals.css"].includes(url.pathname))
        return route.fulfill({ path: "app" + url.pathname });
      if (
        ["/geist.woff2", "/geist-mono.woff2", "/parcel-hero.webp"].includes(
          url.pathname,
        )
      )
        return route.fulfill({ path: "public" + url.pathname });
    }
    if (url.origin === issuer) {
      const headers = {
        "access-control-allow-origin": portal,
        "access-control-expose-headers": "content-range",
      };
      if (url.pathname === "/auth/v1/settings")
        return route.fulfill({
          headers,
          json: { external: { google: false } },
        });
      if (url.pathname === "/rest/v1/saved_parcels") {
        if (method === "POST") {
          const row = request.postDataJSON();
          if (!saved.includes(row.tracking)) saved.unshift(row.tracking);
          return route.fulfill({ status: 201, headers });
        }
        if (method === "DELETE") {
          saved = saved.filter(
            (x) => "eq." + x !== url.searchParams.get("tracking"),
          );
          return route.fulfill({ status: 204, headers });
        }
        const offset = Number(url.searchParams.get("offset") || 0);
        if (offset === 8) await secondPage.promise;
        if (offset >= saved.length && offset)
          return route.fulfill({
            status: 416,
            headers,
            json: { code: "PGRST103", message: "Range not satisfiable" },
          });
        const rows = saved
          .slice(offset, offset + 8)
          .map((tracking) => ({ tracking }));
        return route.fulfill({
          headers: {
            ...headers,
            "content-range":
              (rows.length ? offset + "-" + (offset + rows.length - 1) : "*") +
              "/" +
              saved.length,
          },
          json: rows,
        });
      }
    }
    return route.abort();
  });
  return page;
}
try {
  const guest = await customer(false);
  await guest.goto(portal + "/?signin");
  await guest.getByText("Google sign-in isn’t available yet.").waitFor();
  assert.equal(
    await guest
      .getByRole("button", { name: "Continue with Google" })
      .isEnabled(),
    false,
  );
  await guest.getByText("Track without signing in").click();
  await guest.locator("#tracking").fill(code);
  await guest.getByRole("button", { name: "Track", exact: true }).click();
  await guest.getByText("Sign in to save this parcel").waitFor();
  assert.equal(saved.length, 0);
  console.log("PASS Guest tracking and disabled provider");
  const page = await customer(true);
  await page.goto(portal + "/?tracking=" + code);
  await page.getByText("Save to My parcels", { exact: true }).waitFor();
  assert.equal(saved.length, 0);
  await page.getByText("Save to My parcels", { exact: true }).click();
  await page.getByText("Saved to My parcels").click();
  await page.getByText("Saved parcels (1)").waitFor();
  const second = trackingNumber();
  await page.locator("#tracking").fill(second);
  await page.getByRole("button", { name: "Track", exact: true }).click();
  await page.getByText("Saved to My parcels").click();
  await page.getByText("Saved parcels (2)").waitFor();
  assert.deepEqual(saved, [second, code]);
  console.log("PASS Shared links, manual save and automatic save");
  const refresh = page.getByRole("button", { name: "Refresh progress" });
  status = "Delivered";
  await refresh.click();
  await page
    .locator(".saved-card .badge")
    .first()
    .getByText("Delivered")
    .waitFor();
  assert.match(
    await page.locator(".saved-card p.muted").first().innerText(),
    /19 Dec 2026.*10:00.*Jamaica/,
  );
  failed = true;
  await refresh.click();
  await page.waitForLoadState("networkidle");
  await page
    .locator(".saved-card")
    .first()
    .getByText("Last known progress. Refresh pending.")
    .waitFor();
  assert.equal(
    await page.locator(".saved-card .badge").first().innerText(),
    "Delivered",
  );
  console.log("PASS Jamaica time and retained status during network failure");
  failed = false;
  saved = Array.from({ length: 9 }, () => trackingNumber());
  await page.reload();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("Page 2 of 2").waitFor();
  assert.equal(await page.getByText("Remove from list").count(), 0);
  secondPage.resolve();
  const last = saved[8];
  await page.getByText(last, { exact: true }).waitFor();
  assert.equal(await page.locator(".saved-card").count(), 1);
  page.once("dialog", (d) => d.accept());
  await page.getByText("Remove from list").click();
  await page.getByText("Saved parcels (8)").waitFor();
  assert.equal(saved.includes(last), false);
  await page.getByText(saved[0], { exact: true }).waitFor();
  assert.equal(await page.locator(".saved-card").count(), 8);
  saved = saved.concat(trackingNumber());
  await refresh.click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("Page 2 of 2").waitFor();
  await page.getByText(saved[8], { exact: true }).waitFor();
  saved = saved.slice(0, 8);
  await refresh.click();
  await page.getByText("Saved parcels (8)").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS Bookmark pagination after last removal");
} finally {
  await browser.close();
}
