import { Suspense } from "react";
import type { Metadata } from "next";
import { DoctorForm } from "@/components/settings/doctor-form";
import { SignOutButton } from "@/components/sign-out-button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { roleLabel } from "@/lib/auth/roles";
import { listDoctors } from "@/lib/consult/data";
import { signatureUrls } from "@/lib/consult/signatures";

export const metadata: Metadata = { title: "Profile · DDO Healthcare Clinic" };

export default function ProfilePage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <h1 className="text-3xl font-bold">My profile</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const profile = await getCurrentProfile();
  if (!profile) return <p>Your account has no role yet. Please ask Dr. Ocampo to set it up.</p>;
  const isDoctor = profile.role === "admin" || profile.role === "doctor";
  const me = isDoctor && !profile.isShared ? (await listDoctors()).find((d) => d.user_id === profile.id) ?? null : null;
  const sig = me ? await signatureUrls([me]) : {};

  return (
    <>
      <section className="rounded-xl border border-border p-4">
        <div className="text-xl font-semibold">{profile.fullName || "—"}</div>
        <div className="text-muted-foreground">
          {roleLabel(profile.role)}
          {profile.isShared ? " · shared guest-doctor login" : ""}
        </div>
      </section>
      {isDoctor && !profile.isShared && (
        <section className="rounded-xl border border-border p-4">
          <h2 className="mb-1 text-xl font-bold">Doctor details (printed on prescriptions)</h2>
          {!me && <p className="mb-3 text-muted-foreground">Fill these in once so your name, PRC, PTR and signature appear on printouts.</p>}
          <DoctorForm doctor={me} signatureUrl={me?.signature_path ? (sig[me.signature_path] ?? null) : null} mode="mine" />
        </section>
      )}
      {profile.isShared && (
        <p className="rounded-xl bg-secondary p-4">
          This is the shared login for cover doctors. Each cover doctor’s details are kept by Dr. Ocampo in Settings → Doctors, and you choose your name when you open a consult.
        </p>
      )}
      <SignOutButton />
    </>
  );
}
