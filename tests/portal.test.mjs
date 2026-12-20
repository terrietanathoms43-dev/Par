import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

test("Git-connected Vercel build publishes only customer assets and routes exact lookups", () => {
  const config = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.equal(config.framework, null);
  assert.equal(config.buildCommand, "node tracking/build.mjs --static");
  assert.equal(config.outputDirectory, "out/customer");
  assert.deepEqual(config.rewrites, [{
    source: "/api/track",
    destination: "https://parceliq-tracking.vercel.app/api/track",
  }]);
  execFileSync(process.execPath, ["tracking/build.mjs", "--static"]);
  const assets = readdirSync(config.outputDirectory).sort();
  assert.deepEqual(assets, [
    "GEIST-LICENSE.txt", "geist-mono.woff2", "geist.woff2", "globals.css",
    "index.html", "parcel-hero.webp", "refinement.css", "tracking.js",
  ]);
  const js = readFileSync(join(config.outputDirectory, "tracking.js"), "utf8");
  assert.ok(js.includes("/api/track"));
  assert.ok(js.includes("https://parceliq.terrietanathoms43.chatgpt.site"));
  assert.doesNotMatch(js, /PARCELIQ_SITE_API_TOKEN|OAI-Sites-Authorization|PARCELIQ_OWNER_EMAIL/);
});
