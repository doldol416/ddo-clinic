"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { billStatus, computeBill, type DiscountType, type PayMethod } from "@/lib/billing/billing";

type Result = { ok: true; id?: string; message?: string } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NET = "Could not save. Check your internet and try again.";
const money = (s: string | number) => Math.round(Number(String(s).replace(/[₱,\s]/g, "")) * 100) / 100;

function refresh(visitId: string, patientId?: string) {
  revalidatePath(`/visits/${visitId}`);
  revalidatePath("/billing");
  revalidatePath("/queue");
  revalidatePath("/");
  if (patientId) revalidatePath(`/patients/${patientId}`);
}

export type BillInput = {
  doctor_id: string;
  professional_fee: string;
  clinic_fee: string;
  other_items: { desc: string; amount: string }[];
  discount_type: DiscountType;
  other_discount: string;
  notes: string;
};

export async function saveBill(visitId: string, input: BillInput): Promise<Result> {
  if (!UUID.test(visitId)) return { ok: false, error: "Visit not found." };
  const pf = money(input.professional_fee || 0);
  const clinicFee = money(input.clinic_fee || 0);
  const others = (input.other_items ?? [])
    .filter((o) => o.desc?.trim() || Number(o.amount))
    .map((o) => ({ desc: o.desc.trim().slice(0, 100) || "Other", amount: money(o.amount || 0) }));
  if ([pf, clinicFee, ...others.map((o) => o.amount)].some((n) => !Number.isFinite(n) || n < 0)) {
    return { ok: false, error: "Fees must be numbers, zero or more." };
  }
  if (!["none", "senior", "pwd", "other"].includes(input.discount_type)) return { ok: false, error: "Choose a discount." };
  const c = computeBill({ pf, clinicFee, others, discountType: input.discount_type, otherDiscount: money(input.other_discount || 0) });

  const supabase = await createClient();
  const { data: visit } = await supabase.from("visits").select("patient_id").eq("id", visitId).maybeSingle();
  if (!visit) return { ok: false, error: "Visit not found." };
  const row = {
    visit_id: visitId,
    patient_id: visit.patient_id,
    doctor_id: UUID.test(input.doctor_id) ? input.doctor_id : null,
    professional_fee: pf,
    clinic_fee: clinicFee,
    other_items: others,
    discount_type: input.discount_type,
    discount_amount: c.discount,
    total: c.total,
    notes: input.notes?.trim() || null,
  };
  const { data, error } = await supabase.from("bills").upsert(row, { onConflict: "visit_id" }).select("id");
  if (error?.code === "23514") return { ok: false, error: error.message };
  if (error || !data?.length) return { ok: false, error: NET };
  refresh(visitId, visit.patient_id);
  return { ok: true, id: data[0].id };
}

export async function addPayment(billId: string, input: { amount: string; method: PayMethod; reference: string }): Promise<Result> {
  if (!UUID.test(billId)) return { ok: false, error: "Bill not found." };
  if (!["cash", "gcash", "bank", "card"].includes(input.method)) return { ok: false, error: "Choose how they paid." };
  const amount = money(input.amount);
  if (!(amount > 0)) return { ok: false, error: "Type the amount paid." };
  const ref = input.reference?.trim() || null;
  if ((input.method === "gcash" || input.method === "bank") && !ref) return { ok: false, error: "Type the GCash / bank reference number." };

  const supabase = await createClient();
  const { data: bill } = await supabase.from("bills").select("id, total, visit_id, patient_id, payments(amount, voided)").eq("id", billId).maybeSingle();
  if (!bill) return { ok: false, error: "Bill not found." };
  const before = billStatus(Number(bill.total), (bill.payments ?? []).map((p) => ({ amount: Number(p.amount), voided: p.voided })));
  if (amount > before.balance + 0.004) {
    return { ok: false, error: `That is more than the balance (₱${before.balance.toFixed(2)}). For cash, type the amount due and give change.` };
  }
  const { error } = await supabase.from("payments").insert({ bill_id: billId, amount, method: input.method, reference: ref });
  // The database refuses payments above the balance (e.g. a double tap): say so plainly.
  if (error?.code === "23514") return { ok: false, error: error.message };
  if (error) return { ok: false, error: NET };

  let message = "Payment recorded.";
  if (amount >= before.balance - 0.004) {
    // Fully paid: the visit is done.
    const { data: closed } = await supabase
      .from("visits")
      .update({ status: "done" })
      .eq("id", bill.visit_id)
      .eq("status", "for_billing")
      .select("id");
    await supabase.from("queue_log").insert({ visit_id: bill.visit_id, action: "paid" });
    message = closed?.length ? "Paid in full. The visit is done." : "Paid in full.";
  }
  refresh(bill.visit_id, bill.patient_id);
  return { ok: true, message };
}

export async function voidPayment(paymentId: string, reason: string): Promise<Result> {
  if (!UUID.test(paymentId)) return { ok: false, error: "Payment not found." };
  if (!reason.trim()) return { ok: false, error: "Type why the payment is cancelled." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .update({ voided: true, void_reason: reason.trim().slice(0, 300) })
    .eq("id", paymentId)
    .select("bills(visit_id, patient_id)");
  if (error || !data?.length) return { ok: false, error: NET };
  const b = data[0].bills as unknown as { visit_id: string; patient_id: string };
  refresh(b.visit_id, b.patient_id);
  return { ok: true };
}
