"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ReportFilters({
  from,
  to,
  doctor,
  doctors,
}: {
  from: string;
  to: string;
  doctor: string | null; // null = doctor sees only themselves (no picker)
  doctors: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [f, setF] = useState({ from, to, doctor: doctor ?? "" });
  const go = (v = f) => router.push(`/reports?from=${v.from}&to=${v.to}${v.doctor ? `&doctor=${v.doctor}` : ""}`);
  const preset = (kind: "today" | "month" | "year") => {
    const t = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const v = { ...f, to: t, from: kind === "today" ? t : kind === "month" ? `${t.slice(0, 8)}01` : `${t.slice(0, 5)}01-01` };
    setF(v);
    go(v);
  };
  return (
    <form
      method="get"
      className="flex flex-wrap items-end gap-3 rounded-xl bg-secondary p-3"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <div className="flex flex-col gap-1">
        <Label>From</Label>
        <Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className="w-44 bg-white" />
      </div>
      <div className="flex flex-col gap-1">
        <Label>To</Label>
        <Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className="w-44 bg-white" />
      </div>
      {doctor !== null && (
        <div className="flex flex-col gap-1">
          <Label>Doctor</Label>
          <select value={f.doctor} onChange={(e) => setF({ ...f, doctor: e.target.value })} className="h-12 rounded-lg border border-input bg-white px-3 text-lg">
            <option value="">Whole clinic</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>Dr. {d.name}</option>
            ))}
          </select>
        </div>
      )}
      <Button type="submit">Show</Button>
      <Button type="button" variant="outline" className="bg-white" onClick={() => preset("today")}>Today</Button>
      <Button type="button" variant="outline" className="bg-white" onClick={() => preset("month")}>This month</Button>
      <Button type="button" variant="outline" className="bg-white" onClick={() => preset("year")}>This year</Button>
    </form>
  );
}
