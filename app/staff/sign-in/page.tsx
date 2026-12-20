import { staffIdentity, staffConfig } from "@/lib/staff-session";
import { passwordLogin, logoutPassword } from "@/actions/staff";
import { env } from "cloudflare:workers";
import Image from "next/image";
import Link from "next/link";
import { Brand, ThemeToggle } from "@/components/ui";
import { requestAccess } from "@/actions/parcel";
import { account, ownerMatch } from "@/lib/viewer";
import { chatGPTSignInPath, chatGPTSignOutPath } from "@/app/chatgpt-auth";
import { Package, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string; slow?: string }>;
}) {
  const user = await staffIdentity();
  const params = await searchParams;
  const standalone = env.PARCELIQ_STANDALONE === "1";
  const member = user ? await account(user.userId) : null;
  if (member && member.role !== "pending" && member.role !== "disabled")
    redirect("/staff");
  const isOwner = user && ownerMatch(user.email);
  return (
    <div className="login-page">
      <header className="public-header">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="login-layout">
        <section className="login-card panel">
          <div className="brand-icon big">
            <ShieldCheck size={28} />
          </div>
          <h1>Staff portal</h1>
          {user ? (
            <>
              <p className="muted">Signed in as {user.email}</p>
              {member?.role === "disabled" ? (
                <p>
                  Staff access is disabled. Contact the workspace administrator.
                </p>
              ) : member?.role === "pending" ? (
                <p>
                  Your request is waiting for administrator approval. Return
                  here after approval to open your workspace.
                </p>
              ) : (await searchParams).slow ? (
                <p>Try again in a minute.</p>
              ) : (
                <>
                  <p>
                    {isOwner
                      ? "Activate your administrator account to register shipments and manage staff."
                      : "Your name and email will be shared with the administrator for approval."}
                  </p>
                  <form action={requestAccess}>
                    <button className="button primary">
                      {isOwner ? "Activate workspace" : "Request staff access"}
                    </button>
                  </form>
                </>
              )}
              {user.userId.startsWith("sb:") ? (
                <form action={logoutPassword}>
                  <button className="button secondary">Sign out</button>
                </form>
              ) : (
                <a
                  className="inline-link"
                  href={chatGPTSignOutPath("/staff/sign-in")}
                  target="_top"
                >
                  Sign out
                </a>
              )}
            </>
          ) : (
            <>
              <p className="muted">
                Sign in to manage shipments, record scans and resolve delivery
                issues.
              </p>
              {params.failed && (
                <p className="feedback error" role="alert">
                  Sign-in failed. Check your staff email and password.
                </p>
              )}
              {params.slow && (
                <p role="alert">Too many attempts. Try again in a minute.</p>
              )}
              {staffConfig() ? (
                <form action={passwordLogin} className="form">
                  <label>
                    Staff email
                    <input
                      name="email"
                      type="email"
                      required
                      autoComplete="username"
                      maxLength={254}
                    />
                  </label>
                  <label>
                    Password
                    <input
                      name="password"
                      type="password"
                      required
                      autoComplete="current-password"
                      maxLength={1024}
                    />
                  </label>
                  <button className="button primary">Sign in with email</button>
                  <small className="muted">
                    First sign-in requests staff approval.
                  </small>
                </form>
              ) : standalone ? (
                <p>Staff sign-in needs Supabase configuration.</p>
              ) : null}
              {!standalone && (
                <a
                  className="button primary"
                  href={chatGPTSignInPath("/staff/sign-in")}
                  target="_top"
                >
                  Continue with ChatGPT
                </a>
              )}
            </>
          )}
          <Link href="/" className="inline-link">
            Track a parcel
          </Link>
        </section>
        <div className="login-photo">
          <Image
            fill
            unoptimized
            src="/parcel-hero.webp"
            alt="Parcels at a delivery depot"
            className="hero-photo"
          />
          <div className="login-photo-label">
            <Package size={30} />
            <strong>Parcel operations</strong>
          </div>
        </div>
      </main>
    </div>
  );
}
