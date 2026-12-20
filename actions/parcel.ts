"use server";
import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import {
  account,
  allow,
  database,
  ownerMatch,
  requireViewer,
} from "@/lib/viewer";
import { records, org, type Result } from "@/lib/records";
export type { Result } from "@/lib/records";

export async function requestAccess() {
  const identity = await getChatGPTUser();
  if (!identity || env.PARCELIQ_STANDALONE === "1") redirect("/staff/sign-in");
  if (!(await allow("join", identity.userId, 5)))
    redirect("/staff/sign-in?slow=1");
  const db = database(),
    now = Date.now();
  const owner = ownerMatch(identity.email);
  // A unique owner key binds the configured site owner to one stable, verified Sites ID.
  await db
    .prepare(
      `INSERT INTO staff (id,org_id,email,name,role,owner_key,created_at,updated_at)
   VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`,
    )
    .bind(
      identity.userId,
      org,
      identity.email,
      identity.displayName.slice(0, 100),
      owner ? "admin" : "pending",
      owner ? org : null,
      now,
      now,
    )
    .run();
  const row = await account(identity.userId);
  if (row?.role === "admin") redirect("/staff");
  redirect("/staff/sign-in");
}
export async function changeAccess(_: Result, f: FormData): Promise<Result> {
  const v = await requireViewer(),
    role = String(f.get("role")),
    id = String(f.get("id"));
  if (
    v.role !== "admin" ||
    id === v.id ||
    !["support", "operations", "disabled"].includes(role)
  )
    return { ok: false, message: "Access change is not permitted." };
  const db = database(),
    now = Date.now(),
    event = crypto.randomUUID();
  const [changed] = await db.batch([
    db
      .prepare(
        `INSERT INTO access_log (id,org_id,actor_id,staff_id,role,created_at)
     SELECT ?,org_id,?,id,?,? FROM staff WHERE id=? AND org_id=? AND owner_key IS NULL AND role!=?
     AND EXISTS(SELECT 1 FROM staff WHERE id=? AND org_id=? AND role='admin')`,
      )
      .bind(event, v.id, role, now, id, v.orgId, role, v.id, v.orgId),
    db
      .prepare(
        "UPDATE staff SET role=?,updated_at=? WHERE id=? AND org_id=? AND EXISTS(SELECT 1 FROM access_log WHERE id=?)",
      )
      .bind(role, now, id, v.orgId, event),
    db
      .prepare(
        "DELETE FROM staff_sessions WHERE staff_id=? AND EXISTS(SELECT 1 FROM access_log WHERE id=? AND role='disabled')",
      )
      .bind(id, event),
  ]);
  revalidatePath("/staff/team");
  return changed.meta.changes
    ? { ok: true, message: "Access updated." }
    : { ok: false, message: "No access change was made." };
}
async function write(
  kind: "register" | "voidScan" | "scan" | "open" | "update",
  f: FormData,
): Promise<Result> {
  const v = await requireViewer();
  try {
    if (!(await allow("write", v.id, 120)))
      return {
        ok: false,
        message: "Too many requests. Try again in one minute.",
      };
    const result = await records(database())[kind](v, f);
    if (result.ok) revalidatePath("/staff", "layout");
    return result;
  } catch {
    console.error("ParcelIQ write error", kind);
    return {
      ok: false,
      message:
        "Unable to confirm the update. Check the latest history before trying again.",
    };
  }
}
export async function registerParcel(_: Result, f: FormData) {
  return write("register", f);
}
export async function captureScan(_: Result, f: FormData) {
  return write("scan", f);
}
export async function createIssue(_: Result, f: FormData) {
  return write("open", f);
}
export async function updateIssue(_: Result, f: FormData) {
  return write("update", f);
}

export async function voidScan(_: Result, f: FormData) {
  return write("voidScan", f);
}
