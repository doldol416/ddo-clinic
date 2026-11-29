"use client";

import { useRouter, usePathname } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// A date box that reloads the page for that day (dates are not personal data).
export function DatePicker({ value, param = "date", label = "Day" }: { value: string; param?: string; label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`dp-${param}`}>{label}</Label>
      <Input
        id={`dp-${param}`}
        type="date"
        defaultValue={value}
        className="w-52"
        onChange={(e) => e.target.value && router.push(`${pathname}?${param}=${e.target.value}`)}
      />
    </div>
  );
}
