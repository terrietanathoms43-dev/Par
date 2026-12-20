import { validTracking } from "../../lib/number.mjs";
// Fixed, read-only customer endpoint. Never forward browser cookies or arbitrary headers.
const endpoint = "https://parceliq.terrietanathoms43.chatgpt.site/api/tracking";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST")
    return res.status(405).json({ error: "POST required" });
  const tracking =
    typeof req.body?.tracking === "string"
      ? req.body.tracking.trim().toUpperCase()
      : "";
  if (!validTracking(tracking)) return res.status(400).json({ result: null });
  const key = process.env.PARCELIQ_SITE_API_TOKEN;
  if (!key) return res.status(503).json({ error: "Tracking unavailable" });
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "OAI-Sites-Authorization": "Bearer " + key,
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({ tracking }),
    });
    if (response.status === 429)
      return res.status(429).json({ error: "Try again in one minute" });
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw Error();
    const body = await response.json();
    if (response.status === 404 && body.result === null)
      return res.status(404).json({ result: null });
    const p = body?.result;
    if (!response.ok || p?.tracking !== tracking || !Array.isArray(p.timeline))
      throw Error();
    const timeline = p.timeline.map(({ status, facility, createdAt }) => ({
      status,
      facility,
      createdAt,
    }));
    return res.status(200).json({
      result: {
        tracking,
        status: p.status,
        facility: p.facility,
        updatedAt: p.updatedAt,
        needsAttention: p.needsAttention === true,
        eta:
          typeof p.eta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.eta)
            ? p.eta
            : null,
        timeline,
      },
    });
  } catch {
    return res.status(502).json({ error: "Tracking unavailable" });
  }
}
