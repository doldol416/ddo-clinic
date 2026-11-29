import { cache } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/auth/roles";

export type Profile = { id: string; fullName: string; role: Role; isShared: boolean };

// The logged-in person's profile, or null if not logged in / no profile.
// Reads cookies, so callers must sit behind a <Suspense> boundary.
// cache(): asked several times per page, looked up once.
export const getCurrentProfile = cache(async function getCurrentProfile(): Promise<Profile | null> {
  // Supabase checks the clock (login expiry), so this must run per request.
  await connection();
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getClaims();
    const userId = auth?.claims?.sub;
    if (!userId) return null;

    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, role, is_shared, active")
      .eq("id", userId)
      .maybeSingle();
    // A switched-off account is treated like no account ("no role yet" screen).
    if (error || !data || data.active === false) return null;

    return { id: data.id, fullName: data.full_name, role: data.role as Role, isShared: Boolean(data.is_shared) };
  } catch {
    return null;
  }
});
