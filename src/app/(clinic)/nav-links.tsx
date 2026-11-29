"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, CalendarDays, CircleUserRound, LayoutDashboard, ListOrdered, ReceiptText, Settings, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/queue", label: "Queue", icon: ListOrdered },
  { href: "/patients", label: "Patients", icon: Users },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/billing", label: "Billing", icon: ReceiptText },
];

export function NavLinks({ showAdmin = false, showReports = false }: { showAdmin?: boolean; showReports?: boolean }) {
  return <Links showAdmin={showAdmin} showReports={showReports} pathname={usePathname()} />;
}

// Plain version (nothing highlighted) shown while the page loads.
export function NavLinksPlain() {
  return <Links showAdmin={false} showReports={false} pathname="" />;
}

function Links({ showAdmin, showReports, pathname }: { showAdmin: boolean; showReports: boolean; pathname: string }) {
  const links = [
    ...LINKS,
    ...(showReports ? [{ href: "/reports", label: "Reports", icon: BarChart3 }] : []),
    ...(showAdmin ? [{ href: "/settings", label: "Settings", icon: Settings }] : []),
    { href: "/profile", label: "Profile", icon: CircleUserRound },
  ];

  return (
    <>
      {links.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-w-[4.25rem] flex-1 flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-white/75 md:min-w-0 md:flex-none md:flex-row md:gap-3 md:px-3 md:text-base",
              "hover:bg-white/10 hover:text-white",
              active && "bg-primary text-white hover:bg-primary",
            )}
          >
            <Icon className="size-6 md:size-5" aria-hidden />
            {label}
          </Link>
        );
      })}
    </>
  );
}
