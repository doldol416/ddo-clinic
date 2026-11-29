import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  ["clinic", "/settings", "Clinic"],
  ["doctors", "/settings/doctors", "Doctors"],
  ["users", "/settings/users", "User accounts"],
  ["audit", "/settings/audit", "Audit log & backup"],
] as const;

export function SettingsTabs({ active }: { active: (typeof TABS)[number][0] }) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-border">
      {TABS.map(([key, href, label]) => (
        <Link
          key={key}
          href={href}
          aria-current={active === key ? "page" : undefined}
          className={cn(
            "border-b-4 border-transparent px-4 py-3 text-lg font-semibold whitespace-nowrap text-muted-foreground",
            active === key && "border-primary text-primary",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
