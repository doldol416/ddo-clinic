import { cn } from "@/lib/utils";

const LOOK = {
  missing: ["Consent missing", "bg-red-100 text-red-800"],
  declined: ["Consent declined", "bg-amber-100 text-amber-800"],
  signed: ["Consent signed", "bg-secondary text-primary"],
} as const;

export function ConsentTag({ status }: { status: keyof typeof LOOK }) {
  const [label, look] = LOOK[status];
  return <span className={cn("inline-block rounded-full px-3 py-0.5 text-sm font-semibold whitespace-nowrap", look)}>{label}</span>;
}
