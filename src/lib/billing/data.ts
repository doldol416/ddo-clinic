import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fullName } from "@/lib/patients/patient";
import type { DiscountType, PayMethod } from "./billing";

export type Payment = {
  id: string;
  bill_id: string;
  amount: number;
  method: PayMethod;
  reference: string | null;
  paid_at: string;
  pay_date: string;
  received_by: string | null;
  voided: boolean;
  void_reason: string | null;
};

export type Bill = {
  id: string;
  visit_id: string;
  patient_id: string;
  doctor_id: string | null;
  professional_fee: number;
  clinic_fee: number;
  other_items: { desc: string; amount: number }[];
  discount_type: DiscountType;
  discount_amount: number;
  total: number;
  notes: string | null;
  slip_no: number;
  created_at: string;
  payments: Payment[];
};

const num = <T extends Record<string, unknown>>(row: T, keys: string[]) => {
  const out = { ...row } as Record<string, unknown>;
  for (const k of keys) out[k] = Number(out[k] ?? 0);
  return out as T;
};

function normalize(b: Record<string, unknown>): Bill {
  const bill = num(b, ["professional_fee", "clinic_fee", "discount_amount", "total"]) as unknown as Bill;
  bill.payments = ((b.payments as Record<string, unknown>[]) ?? [])
    .map((p) => num(p, ["amount"]) as unknown as Payment)
    .sort((a, z) => a.paid_at.localeCompare(z.paid_at));
  return bill;
}

export async function getBillForVisit(visitId: string): Promise<Bill | null> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("bills").select("*, payments(*)").eq("visit_id", visitId).maybeSingle();
  return data ? normalize(data) : null;
}

export async function getBill(id: string): Promise<Bill | null> {
  await connection();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("bills").select("*, payments(*)").eq("id", id).maybeSingle();
  return data ? normalize(data) : null;
}

export type PaymentRow = Payment & { patientName: string; slip_no: number; visit_id: string };

export async function paymentsOn(date: string): Promise<PaymentRow[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from("payments")
    .select("*, bills(slip_no, visit_id, patients(last_name, first_name, middle_name, suffix))")
    .eq("pay_date", date)
    .order("paid_at");
  return (data ?? []).map((p) => {
    const b = p.bills as unknown as { slip_no: number; visit_id: string; patients: Parameters<typeof fullName>[0] };
    return { ...(num(p, ["amount"]) as unknown as Payment), slip_no: b.slip_no, visit_id: b.visit_id, patientName: fullName(b.patients) };
  });
}

export type OpenBill = Bill & { patientName: string; visit_date: string };

// Bills not fully paid (any day), newest first.
export async function unpaidBills(): Promise<OpenBill[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from("bills")
    .select("*, payments(*), patients(last_name, first_name, middle_name, suffix), visits(visit_date)")
    .gt("total", 0)
    .order("created_at", { ascending: false })
    .limit(300);
  return (data ?? [])
    .map((b) => ({
      ...normalize(b),
      patientName: fullName(b.patients as unknown as Parameters<typeof fullName>[0]),
      visit_date: (b.visits as unknown as { visit_date: string }).visit_date,
    }))
    .filter((b) => b.payments.filter((p) => !p.voided).reduce((s, p) => s + p.amount, 0) < b.total - 0.004);
}
