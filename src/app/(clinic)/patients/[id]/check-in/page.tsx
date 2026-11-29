import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckInForm } from "@/components/queue/check-in-form";
import { PatientAvatar } from "@/components/patients/patient-avatar";
import { getPatient, signedUrls } from "@/lib/patients/data";
import { ageLabel, ageYears, fullName } from "@/lib/patients/patient";
import { getAppointment } from "@/lib/calendar/data";

export const metadata: Metadata = { title: "Add to queue · DDO Healthcare Clinic" };

export default function CheckInPage({ params, searchParams }: PageProps<"/patients/[id]/check-in">) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <h1 className="text-3xl font-bold">Add to today’s queue</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/patients/[id]/check-in">, "params" | "searchParams">) {
  const { id } = await params;
  const sp = await searchParams;
  const p = await getPatient(id);
  if (!p) notFound();
  const appt = typeof sp.appt === "string" ? await getAppointment(sp.appt) : null;
  const photos = await signedUrls([p.photo_path]);
  return (
    <>
      <div className="flex items-center gap-3 rounded-xl bg-secondary p-3">
        <PatientAvatar url={p.photo_path ? (photos[p.photo_path] ?? null) : null} size={56} />
        <div>
          <div className="text-xl font-semibold">{fullName(p)}</div>
          <div className="text-muted-foreground">
            {p.patient_no} · {ageLabel(p.birthdate)} · {p.sex}
          </div>
          {appt && <div className="font-semibold text-primary">Booked appointment at {appt.appt_time} — keeps the slot if on time.</div>}
          {p.consent_status === "missing" && <div className="font-semibold text-destructive">Privacy consent not signed yet — ask the patient to sign (Edit details).</div>}
        </div>
      </div>
      <CheckInForm
        patientId={p.id}
        isFemale={p.sex === "Female"}
        isSenior={(ageYears(p.birthdate) ?? 0) >= 60}
        appointmentId={appt?.id}
        initialReason={appt?.reason ?? ""}
      />
    </>
  );
}
