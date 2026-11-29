import type { QueueEntry } from "@/lib/queue/data";
import { getClinicSettings } from "@/lib/queue/data";
import { getBillForVisit } from "@/lib/billing/data";
import { getConsult, listDoctors } from "@/lib/consult/data";
import { BillForm } from "@/components/billing/bill-form";

// Fees and payment for this visit (doctor sets fees; front desk collects).
export async function BillingSection({ visit }: { visit: QueueEntry }) {
  if (visit.status === "cancelled") return null;
  const [bill, settings, doctors, consult] = await Promise.all([
    getBillForVisit(visit.id),
    getClinicSettings(),
    listDoctors(),
    getConsult(visit.id), // empty for staff (doctor-only); used to pre-pick the doctor
  ]);
  const active = doctors.filter((d) => d.active);
  const doctorId = bill?.doctor_id ?? consult?.doctor_id ?? doctors.find((d) => d.user_id === visit.doctor_id)?.id ?? "";
  const doctor = doctors.find((d) => d.id === doctorId);
  const pf = doctor?.professional_fee ?? settings.default_professional_fee;

  return (
    <section id="billing" className="scroll-mt-6 rounded-xl border border-border p-4">
      <h2 className="mb-3 text-xl font-bold">Billing</h2>
      <BillForm
        visitId={visit.id}
        bill={bill}
        doctors={active}
        defaults={{
          doctorId,
          pf: Number(pf ?? 0),
          clinicFee: settings.default_clinic_fee,
          discount: visit.priority_reason === "senior" ? "senior" : visit.priority_reason === "pwd" ? "pwd" : "none",
        }}
      />
    </section>
  );
}
