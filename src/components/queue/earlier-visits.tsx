"use client";

import { useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { QueueEntry } from "@/lib/queue/data";
import { closeEarlier } from "@/app/(clinic)/queue/actions";

// Visits from earlier days that were left open: staff close them here.
export function EarlierVisits({ visits }: { visits: QueueEntry[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const close = (id: string, status: "done" | "no_show" | "cancelled") =>
    start(async () => {
      const r = await closeEarlier(id, status).catch(() => ({ ok: false as const, error: "Check your internet." }));
      setError(r.ok ? null : r.error);
      router.refresh();
    });

  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
      <h2 className="text-lg font-bold">Unfinished from earlier days — please close them</h2>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {visits.map((v) => (
        <div key={v.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3">
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{v.patientName}</div>
            <div className="text-sm text-muted-foreground">
              {v.visit_date} · {v.chief_complaint}
            </div>
          </div>
          <Button size="sm" disabled={pending} onClick={() => close(v.id, "done")}>Seen</Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => close(v.id, "no_show")}>No-show</Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => close(v.id, "cancelled")}>Cancelled</Button>
        </div>
      ))}
    </section>
  );
}
