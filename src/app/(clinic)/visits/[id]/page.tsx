import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { PatientAvatar } from "@/components/patients/patient-avatar";
import { VitalsForm } from "@/components/queue/vitals-form";
import { ResultUpload } from "@/components/queue/result-upload";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getVisit, getVisitFiles } from "@/lib/queue/data";
import { PRIORITY_LABEL, queueLabel } from "@/lib/queue/queue";
import { VisitClinicalSections } from "./clinical";
import { logAudit } from "@/lib/audit";

export const metadata: Metadata = { title: "Visit · DDO Healthcare Clinic" };

const STATUS_TEXT: Record<string, string> = {
  waiting: "Waiting — vitals needed",
  ready: "Ready to be called",
  in_consult: "In consult",
  for_billing: "For billing",
  done: "Done",
  no_show: "No-show",
  cancelled: "Cancelled",
};

export default function VisitPage({ params, searchParams }: PageProps<"/visits/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <Link href="/queue" className="flex w-fit items-center gap-2 font-semibold text-primary">
        <ArrowLeft aria-hidden className="size-5" /> Queue
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">Loading visit…</p>}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/visits/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const sp = await searchParams;
  const [v, profile] = await Promise.all([getVisit(id), getCurrentProfile()]);
  if (!v) notFound();
  await logAudit("view", "visit", v.id, v.patient_id);
  const files = await getVisitFiles(v.id);
  const isClinician = profile?.role === "admin" || profile?.role === "doctor";
  const label = queueLabel(v.is_priority, v.queue_no);

  return (
    <>
      {sp.new === "1" && (
        <section className="flex flex-col items-center gap-1 rounded-2xl bg-primary p-6 text-center text-white">
          <div className="text-sm font-semibold tracking-widest uppercase opacity-80">Queue number</div>
          <div className="font-heading text-7xl font-extrabold">{label}</div>
          <div className="text-lg">Please give this number to the patient. Next: take vitals below.</div>
        </section>
      )}

      <header className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <PatientAvatar url={v.photoUrl} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold">
            <Link href={`/patients/${v.patient_id}`} className="hover:underline">{v.patientName}</Link>
          </h1>
          <p className="text-lg text-muted-foreground">
            {v.ageSex} · Visit {v.visit_date} · No. {label}
          </p>
          {v.allergies && <p className="text-lg font-bold text-destructive">Allergies: {v.allergies}</p>}
          <div className="mt-1 flex flex-wrap gap-2">
            <span className="rounded-full bg-secondary px-3 py-0.5 font-semibold text-primary">{STATUS_TEXT[v.status]}</span>
            {v.urgent && <span className="rounded-full bg-red-600 px-3 py-0.5 font-bold text-white">URGENT</span>}
            {v.priority_reason && (
              <span className="rounded-full bg-amber-100 px-3 py-0.5 font-semibold text-amber-800">{PRIORITY_LABEL[v.priority_reason]}</span>
            )}
          </div>
        </div>
      </header>

      <section className="rounded-xl border border-border p-4">
        <h2 className="mb-1 text-xl font-bold">Chief complaint</h2>
        <p className="text-lg">{v.chief_complaint}</p>
      </section>

      <section id="vitals" className="scroll-mt-6 rounded-xl border border-border p-4">
        <h2 className="mb-3 text-xl font-bold">Vitals</h2>
        <VitalsForm
          visitId={v.id}
          initial={{
            bp_systolic: v.bp_systolic,
            bp_diastolic: v.bp_diastolic,
            heart_rate: v.heart_rate,
            resp_rate: v.resp_rate,
            temp_c: v.temp_c,
            spo2: v.spo2,
            weight_kg: v.weight_kg,
            height_cm: v.height_cm,
          }}
        />
      </section>

      <section className="rounded-xl border border-border p-4">
        <h2 className="mb-3 text-xl font-bold">Outside lab / diagnostic results</h2>
        {files.length > 0 && (
          <ul className="mb-4 grid gap-2 sm:grid-cols-2">
            {files.map((f) => (
              <li key={f.id}>
                <a href={f.url ?? "#"} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg border border-border p-2 hover:bg-secondary">
                  {f.content_type.startsWith("image/") && f.url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- private, short-lived link
                    <img src={f.url} alt="" className="size-14 rounded object-cover" />
                  ) : (
                    <FileText className="size-14 text-primary" aria-hidden />
                  )}
                  <span className="font-semibold">{f.label || "Result"}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <ResultUpload visitId={v.id} patientId={v.patient_id} />
      </section>

      <VisitClinicalSections visit={v} isClinician={isClinician} />
    </>
  );
}
