import { Suspense } from "react";
import Image from "next/image";
import { getCurrentProfile } from "@/lib/auth/profile";
import { roleLabel } from "@/lib/auth/roles";
import { SignOutButton } from "@/components/sign-out-button";
import { NavLinks, NavLinksPlain } from "./nav-links";
import { IdleLock } from "@/components/idle-lock";

// Clinic screens: dark menu on the left (bottom bar on phones), page on the right.
export default function ClinicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 flex gap-1 overflow-x-auto bg-foreground p-1 md:sticky md:top-0 md:h-screen md:w-60 md:flex-col md:gap-1 md:p-4"
      >
        <div className="mb-4 hidden items-center gap-3 px-2 md:flex">
          <Image src="/logo.png" alt="" width={40} height={40} className="rounded-lg bg-white" />
          <div className="leading-tight text-white">
            <div className="font-heading text-lg font-bold tracking-wide">DDO</div>
            <div className="text-[10px] tracking-[0.14em] text-white/70">HEALTHCARE CLINIC</div>
          </div>
        </div>
        <Suspense fallback={<NavLinksPlain />}>
          <RoleAwareLinks />
        </Suspense>
        <div className="mt-auto hidden border-t border-white/15 pt-3 md:block">
          <Suspense fallback={null}>
            <WhoAmI />
          </Suspense>
        </div>
      </nav>
      <main className="w-full min-w-0 flex-1 px-4 pt-5 pb-28 md:px-8 md:pt-7 md:pb-10">
        <IdleLock />
        {children}
      </main>
    </div>
  );
}

async function RoleAwareLinks() {
  const profile = await getCurrentProfile();
  return <NavLinks showAdmin={profile?.role === "admin"} showReports={profile?.role === "admin" || profile?.role === "doctor"} />;
}

async function WhoAmI() {
  const profile = await getCurrentProfile();
  return (
    <div className="flex flex-col gap-3 px-2 text-sm text-white/75">
      <div>
        <div className="font-semibold text-white">{profile?.fullName || "Signed in"}</div>
        {roleLabel(profile?.role ?? null)}
      </div>
      <SignOutButton />
    </div>
  );
}
