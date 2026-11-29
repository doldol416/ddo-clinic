import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintFrame } from "@/components/print/print-frame";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getPatient } from "@/lib/patients/data";
import { ageLabel, fullName } from "@/lib/patients/patient";
import { getClinicSettings, getPatientVisits } from "@/lib/queue/data";
import { getDocs, getHistory, getPatientConsults, listDoctors } from "@/lib/consult/data";
import { DOC_TITLE, rxLine, type RxContent } from "@/lib/consult/consult";
import { bmi } from "@/lib/queue/queue";
import { logAudit } from "@/lib/audit";
import { printedNow } from "@/lib/print";

export const metadata: Metadata = { title: "Patient chart copy · DDO Healthcare Clinic" };

// Full chart for the patient's own copy (RA 10173 right to access). Doctors/admin only.
export default function ChartCopyPage({ params }: PageProps<"/print/chart/[id]">) {
  return (
    <div className="min-h-full bg-secondary print:bg-white">
      <Suspense fallback={<p className="p-6">Preparing…</p>}>
        <Chart params={params} />
      </Suspense>
    </div>
  );
}

async function Chart({ params }: Pick<PageProps<"/print/chart/[id]">, "params">) {
  const { id } = await params;
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin" && profile?.role !== "doctor") notFound();
  const p = await getPatient(id);
  if (!p) notFound();
  const [clinic, visits, consults, docs, history, doctors] = await Promise.all([
    getClinicSettings(),
    getPatientVisits(p.id),
    getPatientConsults(p.id),
    getDocs({ patientId: p.id }),
    getHistory(p.id),
    listDoctors(),
  ]);
  await logAudit("print", "patient", p.id, p.id, "full chart copy");
  const dr = (id: string | null) => doctors.find((d) => d.id === id)?.full_name;
  const H = ({ children }: { children: React.ReactNode }) => (
    <h2 className="mt-3 mb-1 border-b border-[#127D78] text-[13px] font-bold text-[#127D78] uppercase">{children}</h2>
  );

  return (
    <PrintFrame paper="short" clinic={clinic} doctor={null} signatureUrl={null} backHref={`/patients/${p.id}`} printedAt={printedNow()}>
      <h1 className="text-center text-base font-bold uppercase">Patient Record — Copy for the Patient</h1>
      <H>Patient</H>
      <p>
        <b>{fullName(p)}</b> · {p.patient_no} · {ageLabel(p.birthdate)} · {p.sex} · born {p.birthdate}
      </p>
      <p>
        {[p.address, p.contact_number, p.civil_status, p.occupation].filter(Boolean).join(" · ")}
        {p.philhealth_no ? ` · PhilHealth ${p.philhealth_no} (${p.philhealth_type ?? ""})` : ""}
      </p>
      <p><b>Allergies:</b> {p.allergies || "None recorded"}</p>

      {history && (
        <>
          <H>Medical history</H>
          {(
            [
              ["Past medical", history.past_medical],
              ["Surgical", history.surgical],
              ["Family", history.family],
              ["Social", history.social],
              ["OB-GYN", history.ob_gyn],
              ["Immunizations", history.immunizations],
              ["Current medicines", history.current_meds],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <p key={k} className="whitespace-pre-wrap"><b>{k}:</b> {v}</p>
            ))}
        </>
      )}

      <H>Visits</H>
      {visits.length === 0 && <p>None.</p>}
      {visits.map((v) => {
        const c = consults.find((x) => x.visit_id === v.id);
        const b = bmi(v.weight_kg, v.height_cm);
        const vd = docs.filter((d) => d.visit_id === v.id && !d.voided);
        return (
          <div key={v.id} className="mb-2 break-inside-avoid">
            <p className="font-bold">
              {v.visit_date} — {v.chief_complaint}
              {c?.doctor_id && dr(c.doctor_id) ? ` · Dr. ${dr(c.doctor_id)}` : ""}
            </p>
            {v.vitals_at && (
              <p>
                Vitals:{" "}
                {[
                  v.bp_systolic && `BP ${v.bp_systolic}/${v.bp_diastolic}`,
                  v.heart_rate && `HR ${v.heart_rate}`,
                  v.resp_rate && `RR ${v.resp_rate}`,
                  v.temp_c && `T ${v.temp_c}°C`,
                  v.spo2 && `SpO2 ${v.spo2}%`,
                  v.weight_kg && `Wt ${v.weight_kg} kg`,
                  v.height_cm && `Ht ${v.height_cm} cm`,
                  b && `BMI ${b}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
            {c?.hpi && <p className="whitespace-pre-wrap"><b>History:</b> {c.hpi}</p>}
            {c?.physical_exam && <p className="whitespace-pre-wrap"><b>Exam:</b> {c.physical_exam}</p>}
            {c?.assessment && <p className="whitespace-pre-wrap"><b>Assessment:</b> {c.assessment}</p>}
            {c && c.diagnoses.length > 0 && <p><b>Diagnoses:</b> {c.diagnoses.map((d) => `${d.code} ${d.name}`).join("; ")}</p>}
            {c?.plan && <p className="whitespace-pre-wrap"><b>Plan:</b> {c.plan}</p>}
            {vd.map((d) => (
              <p key={d.id}>
                <b>{DOC_TITLE[d.kind]}:</b>{" "}
                {d.kind === "rx"
                  ? (d.content as unknown as RxContent).items.map((it) => `${rxLine(it).title} ${rxLine(it).quantity} ${rxLine(it).sig}`).join("; ")
                  : "issued"}
              </p>
            ))}
          </div>
        );
      })}
    </PrintFrame>
  );
}
