// Local Docker development only. Never trust Sites identity headers outside Sites.
import "./sites-env.mjs";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const config = JSON.parse(readFileSync("dist/server/wrangler.json", "utf8"));
const path = "dist/server/local.json";
config.vars = { PARCELIQ_STANDALONE: "1" };
for (const k of [
  "PARCELIQ_STAFF_URL",
  "PARCELIQ_STAFF_PUBLISHABLE_KEY",
  "PARCELIQ_OWNER_EMAIL",
  "PARCELIQ_STAFF_OWNER_ID",
]) {
  if (process.env[k]) config.vars[k] = process.env[k];
}
config.d1_databases[0].migrations_dir = "../../drizzle";
writeFileSync(path, JSON.stringify(config), { mode: 0o600 });
function wrangler(...args) {
  const run = spawnSync(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      ...args,
      "--config",
      path,
      "--persist-to",
      ".wrangler/state",
    ],
    { stdio: "inherit" },
  );
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
wrangler("d1", "migrations", "apply", "DB", "--local");
wrangler(
  "dev",
  "--local",
  "--ip",
  process.env.PARCELIQ_BIND || "127.0.0.1",
  "--port",
  "8787",
  "--inspector-port",
  "0",
);
