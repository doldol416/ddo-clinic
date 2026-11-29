"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COVER_COOKIE } from "@/lib/consult/cover-cookie";
import { createClient } from "@/lib/supabase/server";
import { friendlyAuthError, normalizeEmail } from "@/lib/auth/login-helpers";

export type LoginState = { error: string | null };

export async function signIn(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!email.trim() || !password) return { error: friendlyAuthError("missing") };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
    if (error) {
      // The real reason goes to the server log; the user sees plain English.
      console.error("Login failed:", error.status, error.message);
      return { error: friendlyAuthError(error.message) };
    }
  } catch (e) {
    console.error("Login failed (no connection?):", e);
    return { error: friendlyAuthError("fetch failed") };
  }
  // A new login always starts without a remembered cover doctor.
  (await cookies()).delete(COVER_COOKIE);
  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  // "local" clears this device's login first, even with no internet.
  await supabase.auth.signOut({ scope: "local" });
  // Forget the cover doctor picked on this device, so the next person must choose.
  (await cookies()).delete(COVER_COOKIE);
  redirect("/login");
}
