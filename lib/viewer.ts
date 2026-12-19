import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { org, type Viewer } from "./records";
export type { Viewer } from "./records";
export function database() {
  if (!env.DB) throw new Error("Database is unavailable.");
  return env.DB;
}
export type Member = Viewer & { email: string; ownerKey: string | null };
export type Account = Omit<Member, "role"> & {
  role: Viewer["role"] | "pending" | "disabled";
};
export async function account(id: string) {
  return database()
    .prepare(
      "SELECT id,org_id AS orgId,role,name,email,owner_key AS ownerKey FROM staff WHERE id=? AND org_id=?",
    )
    .bind(id, org)
    .first<Account>();
}
export function ownerMatch(email: string) {
  return (
    !!env.PARCELIQ_OWNER_EMAIL &&
    email.trim().toLowerCase() === env.PARCELIQ_OWNER_EMAIL.trim().toLowerCase()
  );
}
export async function requireViewer(): Promise<Viewer> {
  const user = await getChatGPTUser();
  if (!user) redirect("/staff/sign-in");
  const m = await account(user.userId);
  if (!m || m.role === "pending" || m.role === "disabled")
    redirect("/staff/sign-in");
  return { id: m.id, name: m.name, orgId: m.orgId, role: m.role };
}
export async function allow(scope: string, source: string, max: number) {
  const now = Date.now(),
    bucket = Math.floor(now / 60000);
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(scope + ":" + bucket + ":" + source),
  );
  const hash = Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const db = database();
  const row = await db
    .prepare(
      `INSERT INTO request_limits(id,count,expires) VALUES(?,1,?)
 ON CONFLICT(id) DO UPDATE SET count=count+1 WHERE count<? RETURNING count`,
    )
    .bind(hash, (bucket + 1) * 60000, max)
    .first();
  if (row?.count === 1)
    await db
      .prepare(
        "DELETE FROM request_limits WHERE id IN (SELECT id FROM request_limits WHERE expires < ? LIMIT 200)",
      )
      .bind(now)
      .run();
  return !!row;
}
