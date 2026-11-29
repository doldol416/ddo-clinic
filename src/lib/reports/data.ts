// Loading report data for a date range. Admin sees everything (optionally one
// doctor); a doctor sees only their own patients and fees.
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getActingDoctor, listDoctors } from "@/lib/consult/data";
import type { PayMethod } from "@/lib/billing/billing";

export type ReportData = {
  from: string;
  to: string;
  scope: { doctorId: string | null; doctorUserId: string | null; label: string };
  visits: {
    id: string;
    patient_id: string;
    visit_date: string;
    chief_complaint: string;
    status: string;
    checked_in_at: string;
    called_at: string | null;
    birthdate: string;
    sex: string;
  }[];
  seenBefore: Set<string>;
  diagnoses: { code: string; name: string }[];
  bills: { professional_fee: number; clinic_fee: number; discount_amount: number; total: number; other_items: { amount: number }[] }[];
  payments: { amount: number; method: PayMethod; voided: boolean }[];
};

export async function loadReport(from: string, to: string, doctorFilter: string | null): Promise<ReportData | null> {
  await connection();
  const profile = await getCurrentProfile();
  if (!profile || profile.role === "staff") return null;
  const supabase = await createClient();
  const doctors = await listDoctors();

  // Whose numbers?
  let doctor = null as (typeof doctors)[number] | null;
  if (profile.role === "doctor") doctor = (await getActingDoctor()).doctor;
  else if (doctorFilter) doctor = doctors.find((d) => d.id === doctorFilter) ?? null;
  if (profile.role === "doctor" && !doctor) return null;
  const doctorUserId = doctor?.user_id ?? null;

  let vq = supabase
    .from("visits")
    .select("id, patient_id, visit_date, chief_complaint, status, checked_in_at, called_at, doctor_id, patients(birthdate, sex)")
    .gte("visit_date", from)
    .lte("visit_date", to)
    .neq("status", "cancelled")
    .limit(20000);
  if (doctorUserId) vq = vq.eq("doctor_id", doctorUserId);
  const { data: vRows } = await vq;
  const visits = (vRows ?? []).map((v) => {
    const p = v.patients as unknown as { birthdate: string; sex: string };
    return { ...v, birthdate: p.birthdate, sex: p.sex };
  });

  const ids = [...new Set(visits.map((v) => v.patient_id))];
  const seenBefore = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase.from("visits").select("patient_id").lt("visit_date", from).in("patient_id", ids.slice(i, i + 200)).neq("status", "cancelled");
    for (const r of data ?? []) seenBefore.add(r.patient_id);
  }

  let cq = supabase.from("consults").select("diagnoses, doctor_id, visits!inner(visit_date)").gte("visits.visit_date", from).lte("visits.visit_date", to).limit(20000);
  if (doctor) cq = cq.eq("doctor_id", doctor.id);
  const { data: cRows } = await cq;
  const diagnoses = (cRows ?? []).flatMap((c) => (c.diagnoses as { code: string; name: string }[]) ?? []);

  let bq = supabase
    .from("bills")
    .select("id, professional_fee, clinic_fee, discount_amount, total, other_items, doctor_id, visits!inner(visit_date)")
    .gte("visits.visit_date", from)
    .lte("visits.visit_date", to)
    .limit(20000);
  if (doctor) bq = bq.eq("doctor_id", doctor.id);
  const { data: bRows } = await bq;
  const bills = (bRows ?? []).map((b) => ({
    professional_fee: Number(b.professional_fee),
    clinic_fee: Number(b.clinic_fee),
    discount_amount: Number(b.discount_amount),
    total: Number(b.total),
    other_items: ((b.other_items as { amount: number }[]) ?? []).map((o) => ({ amount: Number(o.amount) })),
  }));

  let pq = supabase.from("payments").select("amount, method, voided, bills!inner(doctor_id)").gte("pay_date", from).lte("pay_date", to).limit(20000);
  if (doctor) pq = pq.eq("bills.doctor_id", doctor.id);
  const { data: pRows } = await pq;
  const payments = (pRows ?? []).map((p) => ({ amount: Number(p.amount), method: p.method as PayMethod, voided: p.voided }));

  return {
    from,
    to,
    scope: { doctorId: doctor?.id ?? null, doctorUserId, label: doctor ? `Dr. ${doctor.full_name}` : "Whole clinic" },
    visits,
    seenBefore,
    diagnoses,
    bills,
    payments,
  };
}
