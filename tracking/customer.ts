import { createClient } from "@supabase/supabase-js";
import {
  validTracking,
  statuses,
  validDate,
  legacyStatus,
} from "../lib/domain.ts";
import type { PublicResult } from "../components/tracking";

export type Parcel = NonNullable<Exclude<PublicResult, string>>;
const url = process.env.PARCELIQ_SUPABASE_URL;
const key = process.env.PARCELIQ_SUPABASE_PUBLISHABLE_KEY;
export const client =
  url && key
    ? createClient(url, key, {
        auth: {
          flowType: "pkce",
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;

export function normalize(raw: string) {
  const code = raw.trim().toUpperCase();
  return validTracking(code) ? code : "";
}

export async function lookupParcel(
  code: string,
  signal: AbortSignal,
): Promise<PublicResult> {
  const tracking = normalize(code);
  if (!tracking) return null;
  try {
    const response = await fetch("/api/track", {
      method: "POST",
      body: JSON.stringify({ tracking }),
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      cache: "no-store",
    });
    if (response.status === 429) return "limited";
    if (!response.headers.get("content-type")?.includes("application/json"))
      return "error";
    const { result } = (await response.json()) as { result?: Parcel | null };
    if (response.status === 404 && result === null) return null;
    if (
      !response.ok ||
      result?.tracking !== tracking ||
      (!statuses.some((status) => status === legacyStatus(result.status)) &&
        result.status !== "Exception") ||
      (result.eta != null &&
        (typeof result.eta !== "string" || !validDate(result.eta))) ||
      !Number.isFinite(result.updatedAt) ||
      typeof result.facility !== "string" ||
      !Array.isArray(result.timeline) ||
      !result.timeline.length ||
      !result.timeline.every(
        (e: Parcel["timeline"][number]) =>
          typeof e?.facility === "string" &&
          Number.isFinite(e.createdAt) &&
          typeof e.status === "string" &&
          (e.status === "Exception" ||
            statuses.some((s) => s === legacyStatus(e.status))),
      )
    )
      return "error";
    // During rollout, older Workers may still send the legacy milestone names.
    const timeline = result.timeline
      .filter((e) => e.status !== "Exception")
      .map(({ facility, createdAt, status }) => ({
        facility,
        createdAt,
        status: legacyStatus(status),
      }));
    if (!timeline.length) return "error";
    const latest = timeline[0];
    if (
      result.status !== "Exception" &&
      (legacyStatus(result.status) !== latest.status ||
        result.updatedAt !== latest.createdAt ||
        result.facility !== latest.facility)
    )
      return "error";
    if (
      timeline.some((e, i) => i > 0 && e.createdAt > timeline[i - 1].createdAt)
    )
      return "error";
    return {
      tracking,
      eta: result.eta ?? null,
      timeline,
      status: latest.status,
      facility: latest.facility,
      updatedAt: latest.createdAt,
      needsAttention:
        result.needsAttention === true || result.status === "Exception",
    };
  } catch {
    return "error";
  }
}

export function canSave(code: string, result: PublicResult): result is Parcel {
  return (
    !!result &&
    typeof result === "object" &&
    !!normalize(code) &&
    result.tracking === normalize(code)
  );
}

export async function saveParcel(
  userId: string,
  code: string,
  result: PublicResult,
) {
  if (!client || !canSave(code, result)) return false;
  const { data } = await client.auth.getSession();
  if (data.session?.user.id !== userId) return false;
  // Postgres derives the owner from the authenticated request.
  const { error } = await client
    .from("saved_parcels")
    .insert({ tracking: result.tracking });
  return !error || error.code === "23505";
}

export async function googleAvailable() {
  if (!url || !key) return false;
  const response = await fetch(url + "/auth/v1/settings", {
    headers: { apikey: key },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) throw Error();
  return (
    ((await response.json()) as { external?: { google?: boolean } }).external
      ?.google === true
  );
}
