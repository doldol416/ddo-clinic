import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { UserRow } from "@/components/settings/user-row";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "User accounts · DDO Healthcare Clinic" };

export default function UsersPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Settings</h1>
      <SettingsTabs active="users" />
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") return <p role="alert">Not allowed — settings are for the admin only.</p>;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users");
  if (error) return <p role="alert" className="text-destructive">Could not load accounts. Check your internet and refresh.</p>;
  const users = (data ?? []) as {
    id: string;
    email: string;
    full_name: string;
    role: "admin" | "doctor" | "staff";
    active: boolean;
    is_shared: boolean;
    last_sign_in_at: string | null;
  }[];

  return (
    <>
      <section className="rounded-xl bg-secondary p-4">
        <h2 className="mb-1 text-lg font-bold">Adding a new person</h2>
        <ol className="list-decimal pl-5">
          <li>In the Supabase dashboard: Authentication → Users → Add user → Create new user (their email, a temporary password, tick Auto Confirm User).</li>
          <li>Come back here: the new account appears below as Staff. Set their name and role, then Save.</li>
          <li>When someone leaves: untick Active and Save (never delete — their records point to them).</li>
        </ol>
      </section>
      <div className="flex flex-col gap-3">
        {users.map((u) => (
          <UserRow key={u.id} user={u} isMe={u.id === profile.id} />
        ))}
      </div>
    </>
  );
}
