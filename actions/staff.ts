"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { allow } from "@/lib/viewer";
import { closeSession, staffConfig, startSession } from "@/lib/staff-session";

export async function passwordLogin(data: FormData) {
  const config = staffConfig(),
    email = String(data.get("email") ?? "")
      .trim()
      .toLowerCase(),
    password = String(data.get("password") ?? "");
  if (
    !config ||
    !email.includes("@") ||
    email.length > 254 ||
    !password ||
    password.length > 1024
  )
    redirect("/staff/sign-in?failed=1");
  const source = (await headers()).get("cf-connecting-ip") || "local";
  if (
    !(await allow("login", source, 15)) ||
    !(await allow("login-email", email, 6))
  )
    redirect("/staff/sign-in?slow=1");
  let ok = false;
  try {
    const client = createClient(config.url, config.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const {
      data: { user, session },
      error,
    } = await client.auth.signInWithPassword({ email, password });
    if (
      !error &&
      user?.email_confirmed_at &&
      user.email &&
      session &&
      user.email.toLowerCase() === email
    ) {
      await startSession(
        { id: user.id, email: user.email },
        session.expires_in,
      );
      ok = true;
    }
    if (session) await client.auth.signOut({ scope: "local" });
  } catch {
    /* Never echo provider responses, credentials or tokens. */
  }
  redirect(ok ? "/staff/sign-in" : "/staff/sign-in?failed=1");
}
export async function logoutPassword() {
  await closeSession();
  redirect("/staff/sign-in");
}
