"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Appointment, DayOff } from "@/lib/calendar/data";
import type { PatientRow } from "@/lib/patients/data";
import { searchPatients } from "@/app/(clinic)/patients/actions";
import { addDayOff, bookAppointment, removeDayOff, setAppointmentStatus } from "@/app/(clinic)/calendar/actions";

type Doc = { id: string; full_name: string };

const STATUS: Record<Appointment["status"], [string, string]> = {
  booked: ["Booked", "bg-blue-100 text-blue-800"],
  arrived: ["Arrived", "bg-amber-100 text-amber-800"],
  done: ["Done", "bg-secondary text-primary"],
  cancelled: ["Cancelled", "bg-gray-200 text-gray-700"],
  no_show: ["No-show", "bg-red-100 text-red-800"],
};

export function DayPanel({
  date,
  isToday,
  appointments,
  daysOff,
  doctors,
  slots,
}: {
  date: string;
  isToday: boolean;
  appointments: Appointment[];
  daysOff: DayOff[];
  doctors: Doc[];
  slots: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) =>
    start(async () => {
      const r = await fn().catch(() => ({ ok: false, error: "Check your internet." }));
      setMsg(r.ok ? (ok ? { text: ok } : null) : { text: r.error ?? "Could not save.", bad: true });
      router.refresh();
    });

  // Booking form
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PatientRow[] | null>(null);
  const [patient, setPatient] = useState<PatientRow | null>(null);
  const [b, setB] = useState({ name: "", contact: "", doctorId: "", time: "", reason: "" });
  const taken = new Set(appointments.filter((a) => a.status === "booked").map((a) => `${a.doctor_id ?? ""}|${a.appt_time}`));
  const [off, setOff] = useState({ doctorId: "", note: "" });
  const drName = (id: string | null) => doctors.find((d) => d.id === id)?.full_name;

  return (
    <div className="flex flex-col gap-4">
      {daysOff.length > 0 && (
        <ul className="flex flex-col gap-1">
          {daysOff.map((d) => (
            <li key={d.id} className="flex items-center gap-2 rounded-lg bg-red-50 p-2 font-semibold text-red-800">
              <span className="flex-1">
                Day off: {d.doctor_id ? `Dr. ${drName(d.doctor_id) ?? ""}` : "whole clinic"}
                {d.note ? ` — ${d.note}` : ""}
              </span>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => removeDayOff(d.id))}>Remove</Button>
            </li>
          ))}
        </ul>
      )}

      {msg && <p role="alert" className={msg.bad ? "font-medium text-destructive" : "font-medium text-primary"}>{msg.text}</p>}

      {appointments.length === 0 ? (
        <p className="text-muted-foreground">No appointments on this day.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {appointments.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-xl font-bold text-primary">{a.appt_time}</span>
                <span className="flex-1 text-lg font-semibold">{a.displayName}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-sm font-bold", STATUS[a.status][1])}>{STATUS[a.status][0]}</span>
              </div>
              <div className="text-muted-foreground">
                {[a.reason, a.doctor_id && `Dr. ${drName(a.doctor_id) ?? ""}`, a.contact_number].filter(Boolean).join(" · ")}
              </div>
              {a.status === "booked" && (
                <div className="flex flex-wrap gap-2">
                  {isToday && (
                    <Link
                      href={a.patient_id ? `/patients/${a.patient_id}/check-in?appt=${a.id}` : `/patients/new?appt=${a.id}`}
                      className="flex h-10 items-center rounded-lg bg-primary px-3 font-semibold text-white"
                    >
                      Arrived → add to queue
                    </Link>
                  )}
                  <Button size="sm" variant="outline" className="h-10" disabled={pending} onClick={() => run(() => setAppointmentStatus(a.id, "no_show"))}>No-show</Button>
                  <Button size="sm" variant="outline" className="h-10" disabled={pending} onClick={() => run(() => setAppointmentStatus(a.id, "cancelled"))}>Cancel</Button>
                </div>
              )}
              {a.visit_id && (
                <Link href={`/visits/${a.visit_id}`} className="font-semibold text-primary hover:underline">Open visit</Link>
              )}
            </li>
          ))}
        </ul>
      )}

      <details className="rounded-xl border-2 border-primary p-4" open={appointments.length === 0}>
        <summary className="cursor-pointer text-xl font-bold">Book an appointment</summary>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () =>
                bookAppointment({
                  patientId: patient?.id ?? "",
                  name: b.name,
                  contact: b.contact,
                  doctorId: b.doctorId,
                  date,
                  time: b.time,
                  reason: b.reason,
                }),
              "Booked.",
            );
            setPatient(null);
            setB({ name: "", contact: "", doctorId: b.doctorId, time: "", reason: "" });
          }}
        >
          {patient ? (
            <div className="flex items-center justify-between rounded-lg bg-secondary p-3">
              <span className="font-semibold">{patient.name} · {patient.ageSex}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setPatient(null)}>Change</Button>
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a registered patient" aria-label="Find patient" />
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => setFound(q.trim() ? ((await searchPatients(q).catch(() => null)) ?? []) : null)}
                >
                  Search
                </Button>
              </div>
              {found && (
                <ul className="flex flex-col gap-1">
                  {found.slice(0, 8).map((p) => (
                    <li key={p.id}>
                      <button type="button" className="w-full rounded-lg border border-border p-2 text-left hover:bg-secondary" onClick={() => { setPatient(p); setFound(null); }}>
                        {p.name} · {p.ageSex} · {p.patient_no}
                      </button>
                    </li>
                  ))}
                  {found.length === 0 && <li className="text-muted-foreground">No match — type the name below for a new patient.</li>}
                </ul>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <Input value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} placeholder="Or new patient: full name" aria-label="New patient name" />
                <Input value={b.contact} onChange={(e) => setB({ ...b, contact: e.target.value })} placeholder="Contact number" inputMode="tel" aria-label="Contact number" />
              </div>
            </>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label>Doctor</Label>
              <select className="h-12 rounded-lg border border-input px-3 text-lg" value={b.doctorId} onChange={(e) => setB({ ...b, doctorId: e.target.value })}>
                <option value="">Any doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>Dr. {d.full_name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <Label>Time</Label>
              <select className="h-12 rounded-lg border border-input px-3 text-lg" value={b.time} onChange={(e) => setB({ ...b, time: e.target.value })}>
                <option value="">Choose a time</option>
                {slots.map((t) => (
                  <option key={t} value={t} disabled={taken.has(`${b.doctorId}|${t}`)}>
                    {t}{taken.has(`${b.doctorId}|${t}`) ? " (booked)" : ""}
                  </option>
                ))}
              </select>
              {slots.length === 0 && <span className="text-sm text-destructive">The clinic is closed this day (see Settings → hours).</span>}
            </div>
          </div>
          <Input value={b.reason} onChange={(e) => setB({ ...b, reason: e.target.value })} placeholder="Reason (e.g. follow-up BP check)" aria-label="Reason" />
          <Button type="submit" size="lg" disabled={pending || !ready || !b.time}>Book</Button>
        </form>
      </details>

      <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer text-lg font-bold">Mark a day off</summary>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select className="h-12 rounded-lg border border-input px-3 text-lg" value={off.doctorId} onChange={(e) => setOff({ ...off, doctorId: e.target.value })}>
            <option value="">Whole clinic closed</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>Dr. {d.full_name} off</option>
            ))}
          </select>
          <Input value={off.note} onChange={(e) => setOff({ ...off, note: e.target.value })} placeholder="Note (e.g. hospital duty)" aria-label="Day off note" />
          <Button type="button" disabled={pending} onClick={() => run(() => addDayOff(date, off.doctorId, off.note), "Day off saved.")}>Save day off</Button>
        </div>
      </details>
    </div>
  );
}
