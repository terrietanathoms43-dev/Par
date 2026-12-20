import { publicTrack } from "@/lib/dal";
import { validTracking } from "@/lib/domain";
export const dynamic = "force-dynamic";
// A read-only endpoint. Never return a shipment row or a raw event.
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return Response.json({ error: "Use JSON" }, { status: 415 });
  if (Number(request.headers.get("content-length")) > 256)
    return Response.json({ error: "Too large" }, { status: 413 });
  const input = await request.json().catch(() => null);
  const code =
    input &&
    typeof input === "object" &&
    "tracking" in input &&
    typeof input.tracking === "string"
      ? input.tracking.trim().toUpperCase()
      : "";
  if (!validTracking(code))
    return Response.json({ result: null }, { status: 400 });
  const result = await publicTrack(code);
  if (result === "limited")
    return Response.json(
      { error: "Try again later" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  return Response.json({ result }, { status: result ? 200 : 404 });
}
