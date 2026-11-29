import { Suspense } from "react";
import Link from "next/link";
import { Search, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { SignOutButton } from "@/components/sign-out-button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canOpenAdminPage, roleLabel } from "@/lib/auth/roles";

export default function Dashboard() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Welcome />
      </Suspense>
    </div>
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
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/patients/new" className={cn(buttonVariants({ size: "lg" }), "h-16 w-full")}>
          <UserPlus aria-hidden /> Register patient
        </Link>
        <Link href="/patients" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-16 w-full")}>
          <Search aria-hidden /> Find a patient
        </Link>
      </div>
      {canOpenAdminPage(profile.role) && (
        <Link href="/settings" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full")}>
          Clinic settings
        </Link>
      )}
      {/* On phones the menu has no Log out, so keep it here */}
      <div className="md:hidden">
        <SignOutButton />
      </div>
    </section>
  );
}
