import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export type Role = "admin" | "doctor" | "staff";

export function newClient() {
  return createClient(URL, KEY, { auth: { persistSession: false } });
}

// One sign-in per account per test file (Supabase limits how often you may log in).
const sessions = new Map<Role, Promise<{ client: SupabaseClient; userId: string }>>();

export function signInAs(role: Role): Promise<{ client: SupabaseClient; userId: string }> {
  if (!sessions.has(role)) sessions.set(role, freshSignIn(role));
  return sessions.get(role)!;
}

async function freshSignIn(role: Role): Promise<{ client: SupabaseClient; userId: string }> {
  const upper = role.toUpperCase();
  const email = process.env[`TEST_${upper}_EMAIL`];
  const password = process.env[`TEST_${upper}_PASSWORD`];
  if (!email || !password) throw new Error(`TEST_${upper}_EMAIL / TEST_${upper}_PASSWORD missing in .env.local`);
  const client = newClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Could not sign in as ${role}: ${error.message}`);
  return { client, userId: data.user.id };
}

// One fixed test patient, reused on every run, so the checks never pile up
// junk charts. Delete it (SQL Editor) before opening day — see PLAN.md.
export const TEST_PATIENT_ID = "00000000-0000-4000-8000-00000000a11c";
export const TEST_PATIENT = {
  id: TEST_PATIENT_ID,
  last_name: "ZZ-RLS-TEST",
  first_name: "Do Not Use",
  sex: "Female",
  birthdate: "1990-01-01",
};
// A 1x1 transparent PNG, for storage checks.
export const TINY_PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="),
  (c) => c.charCodeAt(0),
);
