import { build } from "esbuild";
import { mkdir, copyFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
// Only the standalone portal owns the serverless function and its credential.
const staticOnly = process.argv.includes("--static");
const out = staticOnly ? "out/customer" : "out/portal";
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
if (!staticOnly) {
  await mkdir(out + "/api");
  await build({
    entryPoints: ["tracking/api/track.mjs"],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: out + "/api/track.mjs",
  });
}
for (const file of [
  "public/geist.woff2",
  "public/geist-mono.woff2",
  "public/GEIST-LICENSE.txt",
  "public/parcel-hero.webp",
  "app/globals.css",
  "app/refinement.css",
  "tracking/index.html",
]) {
  await copyFile(file, out + "/" + file.replace(/^[^/]+\//, ""));
}
const url = process.env.PARCELIQ_SUPABASE_URL || "";
const key = process.env.PARCELIQ_SUPABASE_PUBLISHABLE_KEY || "";
if (
  (url || key) &&
  (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
    !key.startsWith("sb_publishable_"))
) {
  throw new Error("Use the Supabase project URL and a publishable key only.");
}
await build({
  bundle: true,
  platform: "browser",
  format: "iife",
  minify: true,
  target: "es2020",
  entryPoints: ["tracking/main.tsx"],
  outfile: out + "/tracking.js",
  jsx: "automatic",
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.PARCELIQ_SUPABASE_URL": JSON.stringify(url),
    "process.env.PARCELIQ_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
  },
  alias: {
    "next/link": resolve("tracking/link.tsx"),
    "next/image": resolve("tracking/photo.tsx"),
    "@": resolve("."),
  },
});
