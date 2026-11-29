"use server";

import { redirect } from "next/navigation";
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
  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  // "local" clears this device's login first, even with no internet.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
