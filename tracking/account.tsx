import { formatDate } from "../lib/domain";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Boxes,
  ChevronDown,
  LogOut,
  Mail,
  MapPin,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  Brand,
  ThemeToggle,
  ShipmentProgress,
  Timeline,
  Badge,
  CopyButton,
} from "../components/ui";
import { TrackingForm, type PublicResult } from "../components/tracking";
import { client, googleAvailable, lookupParcel, normalize } from "./customer";
import type { User } from "@supabase/supabase-js";

export function AccountShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-page customer">
      <header className="public-header">
        <Brand />
        <nav className="public-nav">
          <Link href="/?guest" className="customer-link">
            Track a parcel
          </Link>
          <ThemeToggle />
        </nav>
      </header>
      <main className="public-main">{children}</main>
      <footer className="public-footer">
        <Brand />
        <Link href="https://parceliq.terrietanathoms43.chatgpt.site/staff/sign-in">
          Staff portal <ArrowUpRight size={15} />
        </Link>
      </footer>
    </div>
  );
}

export function SignIn({ failed }: { failed: boolean }) {
  const [message, setMessage] = useState(
    failed
      ? "Sign-in was interrupted or the link expired. Please try again."
      : "",
  );
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  const [mode, setMode] = useState<"normal" | "verify" | "forgot">("normal");
  const [address, setAddress] = useState("");
  const [pendingEmail, setPendingEmail] = useState(() => { try { return sessionStorage.getItem("parceliq.pendingVerification") || ""; } catch { return ""; } });
  function rememberVerification(email: string) { setPendingEmail(email); try { sessionStorage.setItem("parceliq.pendingVerification", email); } catch {} }
  function resumeVerification() { setAddress(pendingEmail); setMode("verify"); setMessage(""); }
  const [google, setGoogle] = useState<boolean | null>(null);
  const [check, setCheck] = useState(0);
  useEffect(() => {
    let active = true;
    googleAvailable()
      .then((enabled) => {
        if (active) setGoogle(enabled);
      })
      .catch(() => {
        if (active) setMessage("Could not check Google sign-in. Try again.");
      });
    return () => {
      active = false;
    };
  }, [check]);
  async function start(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    if (!client || busy) return;
    const email = e
      ? String(new FormData(e.currentTarget).get("email")).trim()
      : "";
    const password = e ? String(new FormData(e.currentTarget).get("password") ?? "") : "";
    setBusy(true);
    setMessage("");
    const redirectTo = location.origin + "/";
    try {
      if (e) {
        if (mode === "verify") {
          const { error } = await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirectTo } });
          if (error) throw error;
          setMessage("If confirmation is needed, check your inbox and spam folder.");
        } else if (mode === "forgot") {
          const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: redirectTo + "?recovery=1" });
          if (error) throw error;
          setMessage("If an account exists, check your email for a password reset link.");
        } else if (register) {
          const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
          if (error) throw error;
          if (!data.session) { rememberVerification(email); setMode("verify"); setMessage("Check your inbox and spam folder. If no email arrives, request another confirmation below."); }
        } else {
          const { error } = await client.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
      } else {
        if (!(await googleAvailable())) {
          setGoogle(false);
          return;
        }
        const { error } = await client.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo },
        });
        if (error) throw error;
      }
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      const code = (error as { code?: string } | null)?.code;
      if (code === "email_not_confirmed") { rememberVerification(email); setMode("verify"); }
      setMessage(
        e && status === 429
          ? "Too many requests. Please try again later."
          : e && code === "email_not_confirmed"
          ? "Confirm your email before signing in."
          : e && code === "invalid_credentials"
          ? "Email or password is incorrect. Try again or reset your password."
          : e && (status ?? 0) >= 500
          ? "The authentication service could not complete your request. Please try again later."
          : e
          ? "Unable to continue. Check your details and try again."
          : "Google sign-in is unavailable. Please try again later.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountShell>
      <section className="customer-login panel">
        <div
          className="account-photo"
          role="img"
          aria-label="Parcels ready for delivery"
        />
        <div className="login-body">
          <div className="eyebrow">
            <Boxes size={20} /> My parcels
          </div>
          <h1>{mode === "verify" ? "Verify your email" : mode === "forgot" ? "Reset your password" : register ? "Create your ParcelIQ account" : "Sign in to ParcelIQ"}</h1>
          <p className="muted">
            {mode === "verify" ? "Check your inbox and spam folder for your confirmation email." : mode === "forgot" ? "Enter the email associated with your account to request a password reset link." : "Enter a tracking number once. We’ll save each parcel you track and show its latest progress on all your devices."}
          </p>
          {mode === "normal" && <><button
            className="button secondary"
            disabled={busy || google !== true}
            onClick={() => start()}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.6 12.2q0-1.2-.2-2.2H12v4.2h6a5 5 0 0 1-2.2 3.3v2.8h3.6q3.2-3 3.2-8.1Z"
              />
              <path
                fill="#34A853"
                d="M12 23q4.5 0 7.4-2.7l-3.6-2.8A6.65 6.65 0 0 1 5.7 14H2v2.9A11.2 11.2 0 0 0 12 23Z"
              />
              <path
                fill="#FBBC05"
                d="M5.7 14a6.6 6.6 0 0 1 0-4V7.1H2a11 11 0 0 0 0 9.8Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.4q2.7 0 4.3 1.7L19.5 4A11.15 11.15 0 0 0 2 7.1L5.7 10A6.65 6.65 0 0 1 12 5.4Z"
              />
            </svg>
            Continue with Google
          </button>
          {google === null && message.startsWith("Could not check") && (
            <button
              type="button"
              className="customer-link"
              onClick={() => {
                setMessage("");
                setCheck((x) => x + 1);
              }}
            >
              Retry Google check
            </button>
          )}
          {google === false && (
            <small>Google sign-in isn’t available yet.</small>
          )}
          <div className="account-or">or</div></>}
          <form onSubmit={start}>
            <label htmlFor="email">Email address</label>
            <input
              name="email"
              id="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            {mode === "normal" && <><label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 8 : undefined} required /></>}
            <button className="button primary" disabled={busy}>
              <Mail size={18} /> {busy ? "Please wait…" : mode === "verify" ? "Resend verification email" : mode === "forgot" ? "Send reset link" : register ? "Create account" : "Sign in"}
            </button>
          </form>
          <button type="button" className="customer-link" disabled={busy} onClick={() => { setRegister(mode === "normal" ? !register : false); setMode("normal"); setMessage(""); }}>
            {mode !== "normal" ? "Back to sign in" : register ? "Already have an account? Sign in" : "New to ParcelIQ? Create an account"}
          </button>
          {mode === "normal" && !register && <button type="button" className="customer-link" disabled={busy} onClick={() => { setMode("forgot"); setMessage(""); }}>Forgot password?</button>}
          {mode === "normal" && !register && pendingEmail && <button type="button" className="customer-link" disabled={busy} onClick={resumeVerification}>Resend verification email</button>}
          {message && <p role="status">{message}</p>}
          <a href="https://parceliq.terrietanathoms43.chatgpt.site/staff/sign-in" className="customer-link">Staff login <ArrowUpRight size={15} /></a>
          <Link href="/?guest" className="customer-link">
            Track without signing in
          </Link>
        </div>
      </section>
    </AccountShell>
  );
}

export function ResetPassword() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!client || busy) return;
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== form.get("confirm")) { setMessage("Passwords do not match."); return; }
    setBusy(true);
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      location.replace("/");
    } catch {
      setMessage("Could not update your password. Request a new reset link and try again.");
    } finally { setBusy(false); }
  }
  return <AccountShell><section className="customer-login panel"><div className="login-body"><h1>Choose a new password</h1><form onSubmit={submit}><label htmlFor="new-password">New password</label><input id="new-password" name="password" type="password" autoComplete="new-password" minLength={8} required /><label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" name="confirm" type="password" autoComplete="new-password" minLength={8} required /><button className="button primary" disabled={busy}>Update password</button></form>{message && <p role="status">{message}</p>}</div></section></AccountShell>;
}

const size = 8;
const time = new Intl.DateTimeFormat("en-JM", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Jamaica",
});
type Item = { tracking: string; result: PublicResult; stale?: boolean };
export function Dashboard({
  user,
  onTrack,
}: {
  user: User;
  onTrack: (code: string) => void;
}) {
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState("");
  useEffect(() => {
    let active = true,
      running = false;
    const ac = new AbortController();
    async function load() {
      if (!client || document.hidden || running) return;
      running = true;
      setBusy(true);
      try {
        const { data, count, error } = await client
          .from("saved_parcels")
          .select("tracking", { count: "exact" })
          .eq("user_id", user.id)
          .order("saved_at", { ascending: false })
          .order("tracking")
          .range(page * size, (page + 1) * size - 1)
          .abortSignal(ac.signal);
        if (!active) return;
        if (page > 0 && error?.code === "PGRST103") {
          setItems([]);
          setPage(page - 1);
          return;
        }
        if (error || !data || count === null) throw Error();
        if (!data.length && page > 0) {
          setItems([]);
          setPage(page - 1);
          return;
        }
        setTotal(count);
        setError("");
        const rows = data
          .map(({ tracking }) => normalize(tracking))
          .filter(Boolean);
        setItems((previous) =>
          rows.map(
            (tracking) =>
              previous.find((p) => p.tracking === tracking) ?? {
                tracking,
                result: "loading",
              },
          ),
        );
        await Promise.all(
          rows.map(async (tracking) => {
            const result = await lookupParcel(tracking, ac.signal);
            if (active)
              setItems((list) =>
                list.map((p) => {
                  if (p.tracking !== tracking) return p;
                  if (
                    (result === "error" || result === "limited") &&
                    p.result &&
                    typeof p.result === "object"
                  )
                    return { ...p, stale: true };
                  return { tracking, result };
                }),
              );
          }),
        );
      } catch {
        if (active) setError("Couldn’t refresh your saved parcels. Try again.");
      } finally {
        running = false;
        if (active) setBusy(false);
      }
    }
    void load();
    const timer = window.setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("online", load);
    return () => {
      active = false;
      ac.abort();
      clearInterval(timer);
      window.removeEventListener("online", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [page, refresh, user.id]);
  function changePage(next: number) {
    // Never show a newly selected page with the previous page's actions.
    setItems([]);
    setBusy(true);
    setPage(next);
  }
  async function remove(tracking: string) {
    if (
      !client ||
      !window.confirm(
        "Remove " + tracking + " from My parcels? This won’t affect delivery.",
      )
    )
      return;
    setRemoving(tracking);
    try {
      const { error } = await client
        .from("saved_parcels")
        .delete()
        .eq("user_id", user.id)
        .eq("tracking", tracking);
      if (error) throw error;
      setItems((list) => list.filter((p) => p.tracking !== tracking));
      if (items.length === 1 && page > 0) setPage(page - 1);
      setRefresh((x) => x + 1);
    } catch {
      setError("Couldn’t remove this parcel. Try again.");
    } finally {
      setRemoving("");
    }
  }
  async function signOut() {
    try {
      const result = await client?.auth.signOut({ scope: "local" });
      if (result?.error) throw result.error;
      location.replace("/");
    } catch {
      setError("Sign-out failed. Please try again.");
    }
  }
  return (
    <AccountShell>
      <section className="parcel-home">
        <div className="account-bar">
          <div>
            <h1>My parcels</h1>
            <p className="muted">{user.email}</p>
          </div>
          <button className="button secondary" onClick={signOut}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
        <TrackingForm onTrack={onTrack} />
        <div className="account-bar parcel-summary">
          <div>
            <h2>Saved parcels {total !== null && "(" + total + ")"}</h2>
            <p className="muted">
              Progress refreshes every minute while this page is open.
            </p>
          </div>
          <button
            className="icon-button"
            aria-label="Refresh progress"
            title="Refresh progress"
            disabled={busy}
            onClick={() => setRefresh((x) => x + 1)}
          >
            <RefreshCw size={18} className={busy ? "rotating" : ""} />
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {(total === null || (busy && items.length === 0)) && !error && (
          <p role="status">Loading saved parcels…</p>
        )}
        {total === 0 && (
          <div className="parcel-empty panel">
            <Boxes size={38} />
            <h2>No saved parcels yet</h2>
            <p>Track a parcel above to save it here automatically.</p>
          </div>
        )}
        <div className="parcel-grid">
          {items.map(({ tracking, result, stale }) => (
            <article key={tracking} className="saved-card panel">
              <div className="account-bar">
                <Link
                  className="mono customer-link"
                  href={"/?tracking=" + tracking}
                >
                  {tracking}
                </Link>
                <CopyButton value={tracking} />
              </div>
              {result && typeof result === "object" ? (
                <>
                  <Badge status={result.status} />
                  {stale && (
                    <p role="status">Last known progress. Refresh pending.</p>
                  )}
                  <p className="parcel-facility">
                    <MapPin size={16} />
                    {result.facility}
                  </p>
                  <p className="muted">
                    Last scan · {time.format(result.updatedAt)} (Jamaica)
                  </p>
                  {result.needsAttention && (
                    <p className="notice">
                      The courier is reviewing a delivery issue.
                    </p>
                  )}
                  {result.eta &&
                    !["Delivered", "Returned"].includes(result.status) && (
                      <p>
                        Estimated delivery ·{" "}
                        {formatDate(result.eta + "T12:00:00-05:00")}
                      </p>
                    )}
                  <ShipmentProgress status={result.status} />
                  <details>
                    <summary>
                      Shipment history <ChevronDown size={17} />
                    </summary>
                    <Timeline events={result.timeline} />
                  </details>
                </>
              ) : (
                <p role="status">
                  {result === "loading"
                    ? "Checking progress…"
                    : result === "limited"
                      ? "Please wait a minute before refreshing."
                      : result === null
                        ? "Parcel no longer found."
                        : "Progress temporarily unavailable."}
                </p>
              )}
              <button
                className="forget"
                onClick={() => remove(tracking)}
                disabled={!!removing}
              >
                <Trash2 size={15} />
                Remove from list
              </button>
            </article>
          ))}
        </div>
        {total !== null && total > size && (
          <div className="account-bar">
            <button
              className="button secondary"
              disabled={!page || busy || !!removing}
              onClick={() => changePage(page - 1)}
            >
              Previous
            </button>
            <span>
              Page {page + 1} of {Math.ceil(total / size)}
            </span>
            <button
              className="button secondary"
              disabled={(page + 1) * size >= total || busy || !!removing}
              onClick={() => changePage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </AccountShell>
  );
}
