import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintFrame } from "@/components/print/print-frame";
import { getBill } from "@/lib/billing/data";
import { METHOD_LABEL, billStatus, peso } from "@/lib/billing/billing";
import { getClinicSettings, getVisit } from "@/lib/queue/data";
import { listDoctors } from "@/lib/consult/data";
import { printedNow } from "@/lib/print";
import { logAudit } from "@/lib/audit";

export const metadata: Metadata = { title: "Acknowledgement slip · DDO Healthcare Clinic" };

export default function SlipPage({ params }: PageProps<"/print/slip/[id]">) {
  return (
    <div className="min-h-full bg-secondary print:bg-white">
      <Suspense fallback={<p className="p-6">Preparing…</p>}>
        <Slip params={params} />
      </Suspense>
    </div>
  );
}

async function Slip({ params }: Pick<PageProps<"/print/slip/[id]">, "params">) {
  const { id } = await params;
  const bill = await getBill(id);
  if (!bill) notFound();
  const [visit, clinic, doctors] = await Promise.all([getVisit(bill.visit_id), getClinicSettings(), listDoctors()]);
  if (!visit) notFound();
  await logAudit("print", "bill", bill.id, bill.patient_id, "acknowledgement slip");
  const doctor = doctors.find((d) => d.id === bill.doctor_id);
  const st = billStatus(bill.total, bill.payments);
  const line = (label: string, v: string, bold?: boolean) => (
    <div className={bold ? "flex justify-between border-t border-[#132E2D] pt-1 font-bold" : "flex justify-between"}>
      <span>{label}</span>
      <span>{v}</span>
    </div>
  );

  return (
    <PrintFrame paper="half" clinic={clinic} doctor={null} signatureUrl={null} backHref={`/visits/${bill.visit_id}#billing`} printedAt={printedNow()}>
      <h1 className="mb-2 text-center text-base font-bold tracking-wide uppercase">Payment Acknowledgement</h1>
      <div className="mb-2 grid grid-cols-[auto_1fr] gap-x-2 text-[12px]">
        <b>Slip no.:</b>
        <span>{String(bill.slip_no).padStart(6, "0")}</span>
        <b>Patient:</b>
        <span>{visit.patientName}</span>
        <b>Visit date:</b>
        <span>{visit.visit_date}</span>
        {doctor && (
          <>
            <b>Doctor:</b>
            <span>Dr. {doctor.full_name}</span>
          </>
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        {line("Professional fee", peso(bill.professional_fee))}
        {line("Clinic fee", peso(bill.clinic_fee))}
        {bill.other_items.map((o, i) => (
          <div key={i}>{line(o.desc, peso(o.amount))}</div>
        ))}
        {bill.discount_amount > 0 && line(`Discount${bill.discount_type === "senior" ? " (Senior)" : bill.discount_type === "pwd" ? " (PWD)" : ""}`, `− ${peso(bill.discount_amount)}`)}
        {line("Total", peso(bill.total), true)}
      </div>
      <div className="mt-3 flex flex-col gap-0.5">
        {bill.payments
          .filter((p) => !p.voided)
          .map((p) => (
            <div key={p.id}>{line(`Paid — ${METHOD_LABEL[p.method]}${p.reference ? ` (Ref ${p.reference})` : ""}`, peso(p.amount))}</div>
          ))}
        {line("Balance", peso(st.balance), true)}
      </div>
      <p className="mt-6 rounded border-2 border-[#132E2D] p-2 text-center text-[13px] font-extrabold tracking-wide uppercase">
        This is not an official receipt
      </p>
      <div className="mt-8 ml-auto w-48 border-t border-[#132E2D] pt-0.5 text-center text-[11px]">Received by</div>
    </PrintFrame>
  );
}
