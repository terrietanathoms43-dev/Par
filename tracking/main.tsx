import Link from "next/link";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "next-themes";
import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { TrackingPage, type PublicResult } from "../components/tracking";
import { AccountShell, Dashboard, SignIn, ResetPassword } from "./account";
import {
  canSave,
  client,
  lookupParcel,
  normalize,
  saveParcel,
} from "./customer";

const params = new URLSearchParams(location.search);
const failed =
  params.has("error") || location.hash.includes("error=") || params.has("code");
const original = (params.get("tracking") ?? "")
  .trim()
  .toUpperCase()
  .slice(0, 40);
const pendingKey = "parceliq.pending";
// Retain only the explicit save request through an OAuth redirect in this tab.
function pending() {
  try {
    const data = JSON.parse(sessionStorage.getItem(pendingKey) || "null");
    if (data?.expires > Date.now()) return normalize(data.tracking);
  } catch {}
  return "";
}

function Detail({
  user,
  code,
  auto,
  onTrack,
}: {
  user: User | null;
  code: string;
  auto: boolean;
  onTrack: (code: string) => void;
}) {
  const [result, setResult] = useState<PublicResult>(code ? "loading" : null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (!code) return;
    let active = true,
      running = false;
    const controller = new AbortController();
    async function load() {
      if (document.hidden || running) return;
      running = true;
      const next = await lookupParcel(code, controller.signal);
      if (active) {
        const problem = next === "error" || next === "limited";
        setStale(problem);
        setResult((old) => (problem && canSave(code, old) ? old : next));
      }
      running = false;
    }
    void load();
    const timer = window.setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("online", load);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("online", load);
    };
  }, [code]);
  const savedOnce = useRef(false);
  const ready = canSave(code, result);
  useEffect(() => {
    if (!user || !ready || !auto || savedOnce.current) return;
    let active = true;
    saveParcel(user.id, code, result)
      .then((ok) => {
        if (ok) savedOnce.current = true;
        if (active) setState(ok ? "saved" : "error");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
    // Only the first successful lookup should save. Background refreshes never re-add a removed parcel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, code, user?.id, ready]);
  async function save() {
    if (!user) {
      try {
        sessionStorage.setItem(
          pendingKey,
          JSON.stringify({ tracking: code, expires: Date.now() + 900000 }),
        );
      } catch {}
      // This esbuild entry has no Next.js router.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      location.href = "/?signin";
      return;
    }
    setState("saving");
    try {
      const ok = await saveParcel(user.id, code, result);
      if (ok) savedOnce.current = true;
      setState(ok ? "saved" : "error");
    } catch {
      setState("error");
    }
  }
  const accountNav = client && (
    <Link
      className="button primary customer-nav"
      href={user ? "/" : "/?signin"}
    >
      {user ? "My parcels" : "Sign in"}
    </Link>
  );
  const accountHint = !client ? (
    stale ? (
      <p className="notice" role="status">
        Last known progress. Refresh pending.
      </p>
    ) : null
  ) : code ? (
    <div className="save-strip">
      {state === "saved" ? (
        <Link href="/" className="customer-link" role="status">
          Saved to My parcels
        </Link>
      ) : (
        <button
          type="button"
          onClick={save}
          disabled={state === "saving" || (auto && !!user && state === "idle")}
          className="customer-link"
        >
          {state === "error"
            ? "Couldn’t save. Try again"
            : !user
              ? "Sign in to save this parcel"
              : state === "saving" || auto
                ? "Saving parcel…"
                : "Save to My parcels"}
        </button>
      )}
      {stale && (
        <span role="status">Last known progress. Refresh pending.</span>
      )}
    </div>
  ) : (
    <Link className="customer-link" href={user ? "/" : "/?signin"}>
      {user ? "View my saved parcels" : "Sign in to track multiple parcels"}
    </Link>
  );
  return (
    <TrackingPage
      lookup={code}
      result={result}
      accountNav={accountNav}
      accountHint={accountHint}
      onTrack={onTrack}
    />
  );
}

function Portal() {
  const [user, setUser] = useState<User | null | undefined>(
    client ? undefined : null,
  );
  const [recovery, setRecovery] = useState(params.has("recovery"));
  const [view, setView] = useState({ code: original, owner: "", seq: 0 });
  useEffect(() => {
    if (!client) return;
    let initial = true;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (initial && event !== "INITIAL_SESSION") return;
      const next = session?.user ?? null;
      if (initial && next && !original && !params.has("guest")) {
        const code = pending();
        try {
          sessionStorage.removeItem(pendingKey);
        } catch {}
        if (code) setView({ code, owner: next.id, seq: 1 });
        if (!params.has("recovery") && (failed || params.has("signin"))) history.replaceState(null, "", "/");
      }
      initial = false;
      if (event === "SIGNED_OUT") setView({ code: "", owner: "", seq: 0 });
      setUser(next);
    });
    return () => subscription.unsubscribe();
  }, []);
  if (user === undefined)
    return (
      <AccountShell>
        <p role="status">Opening ParcelIQ…</p>
      </AccountShell>
    );
  function track(raw: string) {
    const code = raw.trim().toUpperCase().slice(0, 40);
    if (!code) return;
    history.replaceState(null, "", "/?tracking=" + encodeURIComponent(code));
    setView((prev) => ({ code, owner: user?.id ?? "", seq: prev.seq + 1 }));
    window.scrollTo(0, 0);
  }
  if (recovery && user) return <ResetPassword />;
  if (recovery && !user) return <SignIn failed={true} />;
  if (!view.code && client && !params.has("guest")) {
    if (user) return <Dashboard key={user.id} user={user} onTrack={track} />;
    if (params.has("signin") || failed) return <SignIn failed={failed} />;
  }
  return (
    <Detail
      key={[view.seq, user?.id].join("-")}
      code={view.code}
      user={user}
      auto={!!user && view.owner === user.id}
      onTrack={track}
    />
  );
}
createRoot(document.getElementById("root")!).render(
  <ThemeProvider defaultTheme="light" attribute="class">
    <Portal />
  </ThemeProvider>,
);
