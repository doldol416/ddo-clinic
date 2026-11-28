import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { SignOutButton } from "@/components/sign-out-button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canOpenAdminPage, roleLabel } from "@/lib/auth/roles";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 p-6">
      <header className="flex items-center gap-3">
        <Image src="/logo.png" alt="DDO Healthcare Clinic logo" width={56} height={56} priority />
        <span className="font-heading text-xl font-bold text-primary">DDO Healthcare Clinic</span>
      </header>
      {/* The part below reads the login, so it loads just after the page frame */}
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Welcome />
      </Suspense>
    </main>
  );
}

async function Welcome() {
  const profile = await getCurrentProfile();

  if (!profile) {
    return (
      <section className="flex flex-col gap-6">
        <p>Your account has no role yet. Please ask Dr. Ocampo to set it up.</p>
        <SignOutButton />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-3xl font-bold">Welcome, {profile.fullName || "friend"}</h1>
        <span className="rounded-full bg-secondary px-4 py-1 font-semibold text-secondary-foreground">
          {roleLabel(profile.role)}
        </span>
      </div>
      {canOpenAdminPage(profile.role) && (
        <Link href="/admin" className={cn(buttonVariants({ size: "lg" }), "w-full")}>
          Admin area
        </Link>
      )}
      <SignOutButton />
    </section>
  );
}
