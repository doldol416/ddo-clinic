"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButtons({ backHref }: { backHref: string }) {
  return (
    <div className="no-print sticky top-0 z-10 flex justify-center gap-2 bg-secondary p-3">
      <Link href={backHref} className="flex h-12 items-center gap-2 rounded-lg border border-border bg-white px-4 text-lg font-semibold">
        <ArrowLeft aria-hidden /> Back
      </Link>
      <Button size="lg" onClick={() => window.print()}>
        <Printer aria-hidden /> Print
      </Button>
    </div>
  );
}
