import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canOpenAdminPage } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Admin · DDO Healthcare Clinic" };

export default function AdminPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <AdminContent />
      </Suspense>
    </main>
  );
}

async function AdminContent() {
  const profile = await getCurrentProfile();
  const backHome = (
    <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full")}>
      Back to home
    </Link>
  );

  // The screen check. The database rules (RLS) are the real lock.
  if (!canOpenAdminPage(profile?.role ?? null)) {
    return (
      <>
        <h1 className="text-3xl font-bold">Not allowed</h1>
        <p role="alert">Not allowed — this page is for the admin only.</p>
        {backHome}
      </>
    );
  }

  return (
    <>
      <h1 className="text-3xl font-bold">Admin area</h1>
      <p>User accounts and clinic settings will be added here in a later phase.</p>
      {backHome}
    </>
  );
}
