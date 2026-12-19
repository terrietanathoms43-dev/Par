import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
import { resolve } from "node:path";
const out = "out/portal";
await mkdir(out + "/api", { recursive: true });
for (const file of [
  "public/geist.woff2",
  "public/geist-mono.woff2",
  "public/GEIST-LICENSE.txt",
  "public/parcel-hero.webp",
  "app/globals.css",
  "app/refinement.css",
  "tracking/index.html",
  "tracking/api/track.mjs",
]) {
  await copyFile(file, out + "/" + file.replace(/^[^/]+\//, ""));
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
  define: { "process.env.NODE_ENV": '"production"' },
  alias: {
    "next/link": resolve("tracking/link.tsx"),
    "next/image": resolve("tracking/photo.tsx"),
    "@": resolve("."),
  },
});
