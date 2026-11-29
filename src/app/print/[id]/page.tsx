import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintFrame } from "@/components/print/print-frame";
import { getDoc, listDoctors } from "@/lib/consult/data";
import { getClinicSettings } from "@/lib/queue/data";
import { getPatient } from "@/lib/patients/data";
import { createClient } from "@/lib/supabase/server";
import { printedNow } from "@/lib/print";
import { ageLabel, fullName } from "@/lib/patients/patient";
import { logAudit } from "@/lib/audit";
import {
  rxLine,
  type CertificateContent,
  type ReferralContent,
  type RequestContent,
  type RxContent,
} from "@/lib/consult/consult";

export const metadata: Metadata = { title: "Print · DDO Healthcare Clinic" };

export default function PrintPage({ params }: PageProps<"/print/[id]">) {
  return (
    <div className="min-h-full bg-secondary print:bg-white">
      <Suspense fallback={<p className="p-6">Preparing…</p>}>
        <Doc params={params} />
      </Suspense>
    </div>
  );
}

const longDate = (d: string | Date) =>
  new Date(typeof d === "string" && d.length === 10 ? d + "T00:00:00+08:00" : d).toLocaleDateString("en-PH", {
    dateStyle: "long",
    timeZone: "Asia/Manila",
  });

async function Doc({ params }: Pick<PageProps<"/print/[id]">, "params">) {
  const { id } = await params;
  const doc = await getDoc(id);
  if (!doc || doc.voided) notFound();
  const [patient, clinic, doctors] = await Promise.all([getPatient(doc.patient_id), getClinicSettings(), listDoctors()]);
  if (!patient) notFound();
  await logAudit("print", "document", doc.id, doc.patient_id, doc.kind);
  const doctor = doctors.find((d) => d.id === doc.doctor_id) ?? null;
  let signatureUrl: string | null = null;
  if (doctor?.signature_path) {
    const supabase = await createClient();
    signatureUrl = (await supabase.storage.from("clinic-files").createSignedUrl(doctor.signature_path, 300)).data?.signedUrl ?? null;
  }
  const printedAt = printedNow();
  const paper = doc.kind.startsWith("referral") ? "short" : "half";

  const patientBlock = (
    <div className="mb-2 grid grid-cols-[auto_1fr] gap-x-2 text-[12px]">
      <b>Patient:</b>
      <span>
        {fullName(patient)} · {ageLabel(patient.birthdate)} · {patient.sex}
      </span>
      <b>Address:</b>
      <span>{patient.address || "—"}</span>
      <b>Date:</b>
      <span>{longDate(doc.created_at)}</span>
    </div>
  );

  let body: React.ReactNode = null;
  if (doc.kind === "rx") {
    const c = doc.content as unknown as RxContent;
    body = (
      <>
        {patientBlock}
        <div className="font-heading text-5xl font-extrabold text-[#127D78]">℞</div>
        <ol className="mt-2 flex flex-col gap-2 pl-5">
          {c.items.map((it, i) => {
            const l = rxLine(it);
            return (
              <li key={i} className="list-decimal">
                <div className="flex justify-between gap-2 font-bold">
                  <span>{l.title}</span>
                  <span>{l.quantity}</span>
                </div>
                {l.sig && <div>{l.sig}</div>}
              </li>
            );
          })}
        </ol>
        {c.notes && <p className="mt-3 whitespace-pre-wrap">{c.notes}</p>}
        {c.follow_up_date && <p className="mt-3 font-semibold">Follow-up: {longDate(c.follow_up_date)}</p>}
      </>
    );
  } else if (doc.kind === "request") {
    const c = doc.content as unknown as RequestContent;
    body = (
      <>
        <h1 className="mb-2 text-center text-base font-bold tracking-wide uppercase">Laboratory / Imaging Request</h1>
        {patientBlock}
        {c.clinical_impression && (
          <p className="mb-2">
            <b>Clinical impression:</b> {c.clinical_impression}
          </p>
        )}
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {c.tests.map((t) => (
            <li key={t}>☑ {t}</li>
          ))}
        </ul>
        {c.others && (
          <p className="mt-2">
            <b>Others:</b> {c.others}
          </p>
        )}
        {c.fasting && (
          <p className="mt-2">
            <b>Fasting:</b> {c.fasting}
          </p>
        )}
      </>
    );
  } else if (doc.kind === "certificate") {
    const c = doc.content as unknown as CertificateContent;
    body = (
      <>
        <h1 className="mb-3 text-center text-base font-bold tracking-wide uppercase">Medical Certificate</h1>
        <p className="mb-3 text-right">{longDate(doc.created_at)}</p>
        <p className="mb-3 leading-relaxed">
          This is to certify that <b>{fullName(patient)}</b>, {ageLabel(patient.birthdate)}, {patient.sex.toLowerCase()}, of{" "}
          {patient.address || "—"}, was seen and examined at this clinic on <b>{c.date_seen ? longDate(c.date_seen) : longDate(doc.created_at)}</b>.
        </p>
        {c.diagnosis && (
          <p className="mb-2">
            <b>Diagnosis:</b> {c.diagnosis}
          </p>
        )}
        {(c.recommendation || c.rest_days) && (
          <p className="mb-2 whitespace-pre-wrap">
            <b>Recommendation:</b> {c.recommendation}
            {c.rest_days ? ` (rest for ${c.rest_days} day${c.rest_days === "1" ? "" : "s"})` : ""}
          </p>
        )}
        <p className="mt-2">
          This certificate is issued upon the request of the patient{c.purpose ? ` for ${c.purpose}` : ""}.
        </p>
      </>
    );
  } else {
    const c = doc.content as unknown as ReferralContent;
    const hospital = doc.kind === "referral_hospital";
    const row = (label: string, v: string) =>
      v ? (
        <p className="mb-1.5 whitespace-pre-wrap">
          <b>{label}:</b> {v}
        </p>
      ) : null;
    body = (
      <>
        <h1 className="mb-3 text-center text-base font-bold tracking-wide uppercase">
          {hospital ? "Referral for Admission" : "Referral Letter"}
        </h1>
        {patientBlock}
        <p className="mb-2">
          <b>To:</b> {hospital ? c.to_name || "The Admitting / ER Physician" : `Dr. ${c.to_name}`}
          {!hospital && c.to_specialty ? `, ${c.to_specialty}` : ""}
          {hospital && c.urgency ? ` — ${c.urgency.toUpperCase()}` : ""}
        </p>
        <p className="mb-2">{hospital ? "Respectfully referring this patient for admission and further management." : "Respectfully referring this patient for your expert evaluation and management."}</p>
        {row("Reason for referral", c.reason)}
        {row("Brief history", c.history)}
        {row("Vital signs", c.vitals)}
        {row("PE findings", c.pe_findings)}
        {row("Working diagnosis", c.working_dx)}
        {row("Medicines given", c.meds_given)}
        {!hospital && row("Question", c.question)}
        <p className="mt-2">Thank you very much.</p>
        {!hospital && (
          <div className="mt-6 border-t-2 border-dashed border-[#132E2D] pt-2 text-[12px]">
            <b>REPLY SLIP</b> — Patient {fullName(patient)} was seen on ____________. Findings / recommendations:
            <div className="mt-8 border-b border-[#132E2D]" />
            <div className="mt-8 border-b border-[#132E2D]" />
            <div className="mt-6 text-right">Signature over printed name: ______________________</div>
          </div>
        )}
      </>
    );
  }

  return (
    <PrintFrame
      paper={paper}
      clinic={clinic}
      doctor={doctor}
      signatureUrl={signatureUrl}
      showS2={doc.kind === "rx"}
      backHref={`/visits/${doc.visit_id}#documents`}
      printedAt={printedAt}
    >
      {body}
    </PrintFrame>
  );
}
