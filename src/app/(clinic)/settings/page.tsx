import { Suspense } from "react";
import type { Metadata } from "next";
import { SettingsForm } from "@/components/settings/settings-form";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getClinicSettings } from "@/lib/queue/data";

export const metadata: Metadata = { title: "Settings · DDO Healthcare Clinic" };

export default function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Settings</h1>
      <SettingsTabs active="clinic" />
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const profile = await getCurrentProfile();
  // The screen check; the database (RLS) is the real lock.
  if (profile?.role !== "admin") {
    return <p role="alert" className="text-lg">Not allowed — settings are for the admin only.</p>;
  }
  return <SettingsForm initial={await getClinicSettings()} />;
}
