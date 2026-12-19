import { createRoot } from "react-dom/client";
import { ThemeProvider } from "next-themes";
import { useEffect, useState } from "react";
import { TrackingPage, type PublicResult } from "../components/tracking";
import { trackFormat } from "../lib/domain";
const lookup = (new URLSearchParams(location.search).get("tracking") || "")
  .trim()
  .toUpperCase()
  .slice(0, 40);
function Portal() {
  const [result, setResult] = useState<PublicResult>(
    lookup && trackFormat.test(lookup) ? "loading" : null,
  );
  useEffect(() => {
    if (!trackFormat.test(lookup)) return;
    const controller = new AbortController();
    fetch("/api/track", {
      method: "POST",
      body: JSON.stringify({ tracking: lookup }),
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.headers.get("content-type")?.includes("application/json")) throw Error();
        const body = await response.json() as {result?: PublicResult};
        if (response.status === 429) return setResult("limited");
        if (response.status === 404 && body.result===null)
          return setResult(null);
        if (!response.ok || !body.result) throw Error();
        setResult(body.result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult("error");
      });
    return () => controller.abort();
  }, []);
  return (
    <ThemeProvider defaultTheme="light" attribute="class">
      <TrackingPage lookup={lookup} result={result} />
    </ThemeProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Portal />);
