import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { org } from "./records";

const cookie = "__Host-parceliq";
const options = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};
export function staffConfig() {
  const url = env.PARCELIQ_STAFF_URL,
    key = env.PARCELIQ_STAFF_PUBLISHABLE_KEY;
  return url &&
    /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) &&
    key?.startsWith("sb_publishable_")
    ? { url, key }
    : null;
}
async function digest(token: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function staffIdentity() {
  const token = (await cookies()).get(cookie)?.value;
  if (token && staffConfig() && env.DB) {
    const member = await env.DB.prepare(
      `SELECT s.id AS userId,s.email,s.name AS displayName
      FROM staff_sessions x JOIN staff s ON s.id=x.staff_id
      WHERE x.id=? AND x.expires>? AND s.org_id=?`,
    )
      .bind(await digest(token), Date.now(), org)
      .first<{ userId: string; email: string; displayName: string }>();
    if (member) return member;
  }
  return env.PARCELIQ_STANDALONE === "1" ? null : getChatGPTUser();
}
export async function closeSession() {
  const jar = await cookies(),
    old = jar.get(cookie)?.value;
  if (old && env.DB)
    await env.DB.prepare("DELETE FROM staff_sessions WHERE id=?")
      .bind(await digest(old))
      .run();
  jar.set(cookie, "", { ...options, maxAge: 0 });
}
export async function startSession(
  user: { id: string; email: string },
  seconds: number,
) {
  const db = env.DB;
  if (!db) throw Error("Database unavailable");
  const id = "sb:" + user.id,
    now = Date.now(),
    token = crypto.randomUUID() + crypto.randomUUID();
  const email = user.email.trim().toLowerCase();
  // Password identities are never linked to Sites accounts by matching email.
  const owner =
    env.PARCELIQ_STAFF_OWNER_ID === user.id &&
    email === env.PARCELIQ_OWNER_EMAIL?.trim().toLowerCase();
  const ttl = Math.min(3600, Math.floor(seconds));
  if (!Number.isFinite(ttl) || ttl <= 0) throw Error("Expired identity");
  await closeSession();
  const [, , created] = await db.batch([
    db.prepare("DELETE FROM staff_sessions WHERE expires<=?").bind(now),
    db
      .prepare(
        `INSERT INTO staff(id,org_id,email,name,role,owner_key,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,
      )
      .bind(
        id,
        org,
        email,
        email.slice(0, 100),
        owner ? "admin" : "pending",
        owner ? org : null,
        now,
        now,
      ),
    db
      .prepare(
        `INSERT INTO staff_sessions(id,staff_id,expires)
      SELECT ?,id,? FROM staff WHERE org_id=? AND id=? AND lower(email)=?`,
      )
      .bind(await digest(token), now + ttl * 1000, org, id, email),
  ]);
  if (!created.meta.changes) throw Error("Staff identity unavailable");
  (await cookies()).set(cookie, token, { ...options, maxAge: ttl });
}
