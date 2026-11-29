// Loading report data for a date range. Admin sees everything (optionally one
// doctor); a doctor sees only their own patients and fees.
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getActingDoctor, listDoctors } from "@/lib/consult/data";
import type { PayMethod } from "@/lib/billing/billing";

// Supabase returns at most 1000 rows per request: read page by page.
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; start < 200_000; start += 1000) {
    const { data, error } = await page(start, start + 999);
    if (error) throw new Error("Could not load report data.");
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export type ReportData = {
  from: string;
  to: string;
  scope: { doctorId: string | null; label: string };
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

type VisitRow = {
  id: string;
  patient_id: string;
  visit_date: string;
  chief_complaint: string;
  status: string;
  checked_in_at: string;
  called_at: string | null;
  patients: { birthdate: string; sex: string };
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

  // A doctor's patients = visits with that doctor's consult or bill.
  let onlyVisits: Set<string> | null = null;
  if (doctor) {
    const [cv, bv] = await Promise.all([
      fetchAll<{ visit_id: string }>((a, b) =>
        supabase.from("consults").select("visit_id, visits!inner(visit_date)").eq("doctor_id", doctor.id).gte("visits.visit_date", from).lte("visits.visit_date", to).range(a, b),
      ),
      fetchAll<{ visit_id: string }>((a, b) =>
        supabase.from("bills").select("visit_id, visits!inner(visit_date)").eq("doctor_id", doctor.id).gte("visits.visit_date", from).lte("visits.visit_date", to).range(a, b),
      ),
    ]);
    onlyVisits = new Set([...cv, ...bv].map((r) => r.visit_id));
  }

  const allVisits = await fetchAll<VisitRow>((a, b) =>
    supabase
      .from("visits")
      .select("id, patient_id, visit_date, chief_complaint, status, checked_in_at, called_at, patients(birthdate, sex)")
      .gte("visit_date", from)
      .lte("visit_date", to)
      .neq("status", "cancelled")
      .order("id")
      .range(a, b) as unknown as PromiseLike<{ data: VisitRow[] | null; error: unknown }>,
  );
  const visits = allVisits
    .filter((v) => !onlyVisits || onlyVisits.has(v.id))
    .map(({ patients: p, ...v }) => ({ ...v, birthdate: p.birthdate, sex: p.sex }));

  const ids = [...new Set(visits.map((v) => v.patient_id))];
  const seenBefore = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await fetchAll<{ patient_id: string }>((a, b) =>
      supabase.from("visits").select("patient_id").lt("visit_date", from).in("patient_id", ids.slice(i, i + 200)).neq("status", "cancelled").range(a, b),
    );
    for (const r of rows) seenBefore.add(r.patient_id);
  }

  const consults = await fetchAll<{ diagnoses: { code: string; name: string }[] }>((a, b) => {
    let q = supabase.from("consults").select("diagnoses, visits!inner(visit_date)").gte("visits.visit_date", from).lte("visits.visit_date", to);
    if (doctor) q = q.eq("doctor_id", doctor.id);
    return q.order("id").range(a, b);
  });
  const diagnoses = consults.flatMap((c) => c.diagnoses ?? []);

  const billRows = await fetchAll<{ professional_fee: number; clinic_fee: number; discount_amount: number; total: number; other_items: { amount: number }[] }>((a, b) => {
    let q = supabase
      .from("bills")
      .select("professional_fee, clinic_fee, discount_amount, total, other_items, visits!inner(visit_date)")
      .gte("visits.visit_date", from)
      .lte("visits.visit_date", to);
    if (doctor) q = q.eq("doctor_id", doctor.id);
    return q.order("id").range(a, b);
  });
  const bills = billRows.map((b) => ({
    professional_fee: Number(b.professional_fee),
    clinic_fee: Number(b.clinic_fee),
    discount_amount: Number(b.discount_amount),
    total: Number(b.total),
    other_items: (b.other_items ?? []).map((o) => ({ amount: Number(o.amount) })),
  }));

  const payRows = await fetchAll<{ amount: number; method: PayMethod; voided: boolean }>((a, b) => {
    let q = supabase.from("payments").select("amount, method, voided, bills!inner(doctor_id)").gte("pay_date", from).lte("pay_date", to);
    if (doctor) q = q.eq("bills.doctor_id", doctor.id);
    return q.order("id").range(a, b);
  });
  const payments = payRows.map((p) => ({ amount: Number(p.amount), method: p.method, voided: p.voided }));

  return {
    from,
    to,
    scope: { doctorId: doctor?.id ?? null, label: doctor ? `Dr. ${doctor.full_name}` : "Whole clinic" },
    visits,
    seenBefore,
    diagnoses,
    bills,
    payments,
  };
}
