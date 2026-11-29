import { Suspense } from "react";
import type { Metadata } from "next";
import { DoctorForm } from "@/components/settings/doctor-form";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { getCurrentProfile } from "@/lib/auth/profile";
import { listDoctors } from "@/lib/consult/data";
import { signatureUrls } from "@/lib/consult/signatures";

export const metadata: Metadata = { title: "Doctors · DDO Healthcare Clinic" };

export default function DoctorsPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Settings</h1>
      <SettingsTabs active="doctors" />
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") return <p role="alert">Not allowed — settings are for the admin only.</p>;
  const doctors = await listDoctors();
  const sigs = await signatureUrls(doctors);
  const covers = doctors.filter((d) => d.is_cover);
  const personal = doctors.filter((d) => !d.is_cover);
  return (
    <>
      <section className="flex flex-col gap-3 rounded-xl border-2 border-primary p-4">
        <h2 className="text-xl font-bold">Add a cover doctor</h2>
        <p className="text-muted-foreground">Cover doctors use the shared guest-doctor login and pick their name before each consult.</p>
        <DoctorForm doctor={null} signatureUrl={null} mode="cover" />
      </section>
      {[
        ["Cover doctors", covers],
        ["Doctors with their own login", personal],
      ].map(([title, list]) => (
        <section key={title as string} className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">{title as string}</h2>
          {(list as typeof doctors).length === 0 && <p className="text-muted-foreground">None yet.</p>}
          {(list as typeof doctors).map((d) => (
            <details key={d.id} className="rounded-xl border border-border p-4">
              <summary className="cursor-pointer text-lg font-semibold">
                Dr. {d.full_name} {d.active ? "" : "(inactive)"}
              </summary>
              <div className="mt-3">
                <DoctorForm doctor={d} signatureUrl={d.signature_path ? (sigs[d.signature_path] ?? null) : null} mode="admin-edit" />
              </div>
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
