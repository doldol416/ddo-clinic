// Consult data on the server. All clinical tables are doctor/admin-only in the
// database (RLS); staff get empty results even if they call these.
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/profile";
import type { Diagnosis, DocKind } from "./consult";

import { COVER_COOKIE } from "./cover-cookie";
export { COVER_COOKIE };

export type Doctor = {
  id: string;
  user_id: string | null;
  is_cover: boolean;
  active: boolean;
  full_name: string;
  specialty: string | null;
  prc_no: string | null;
  ptr_no: string | null;
  s2_no: string | null;
  philhealth_accreditation: string | null;
  signature_path: string | null;
  professional_fee: number | null;
};

export type Consult = {
  id: string;
  visit_id: string;
  patient_id: string;
  doctor_id: string | null;
  hpi: string | null;
  physical_exam: string | null;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  diagnoses: Diagnosis[];
  follow_up_date: string | null;
  created_at: string;
  updated_at: string;
};

export type History = {
  past_medical: string | null;
  surgical: string | null;
  family: string | null;
  social: string | null;
  ob_gyn: string | null;
  immunizations: string | null;
  current_meds: string | null;
};

export type ConsultDoc = {
  id: string;
  visit_id: string;
  patient_id: string;
  doctor_id: string | null;
  kind: DocKind;
  content: Record<string, unknown>;
  voided: boolean;
  created_at: string;
};

export type Drug = {
  id: string;
  generic_name: string;
  brand_name: string | null;
  strength: string | null;
  form: string | null;
  default_sig: string | null;
  default_quantity: string | null;
};

export async function listDoctors(): Promise<Doctor[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("doctors").select("*").order("full_name");
  return (data ?? []) as Doctor[];
}

// The doctor writing right now: the personal doctor record, or — for the shared
// guest-doctor login — the cover doctor picked on this device (cookie).
export async function getActingDoctor(): Promise<{ doctor: Doctor | null; needsPick: boolean; covers: Doctor[] }> {
  const profile = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "doctor")) return { doctor: null, needsPick: false, covers: [] };
  const doctors = await listDoctors();
  if (profile.isShared) {
    const covers = doctors.filter((d) => d.is_cover && d.active);
    const picked = (await cookies()).get(COVER_COOKIE)?.value;
    const doctor = covers.find((d) => d.id === picked) ?? null;
    return { doctor, needsPick: !doctor, covers };
  }
  return { doctor: doctors.find((d) => d.user_id === profile.id) ?? null, needsPick: false, covers: [] };
}

export async function getConsult(visitId: string): Promise<Consult | null> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("consults").select("*").eq("visit_id", visitId).maybeSingle();
  return data as Consult | null;
}

export async function getHistory(patientId: string): Promise<History | null> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("patient_histories").select("*").eq("patient_id", patientId).maybeSingle();
  return data as History | null;
}

export async function getDocs(filter: { visitId?: string; patientId?: string }): Promise<ConsultDoc[]> {
  await connection();
  const supabase = await createClient();
  let q = supabase.from("consult_docs").select("*").order("created_at", { ascending: false }).limit(200);
  if (filter.visitId) q = q.eq("visit_id", filter.visitId);
  if (filter.patientId) q = q.eq("patient_id", filter.patientId);
  const { data } = await q;
  return (data ?? []) as ConsultDoc[];
}

export async function getDoc(id: string): Promise<ConsultDoc | null> {
  await connection();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("consult_docs").select("*").eq("id", id).maybeSingle();
  return data as ConsultDoc | null;
}

export async function getPatientConsults(patientId: string): Promise<Consult[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("consults").select("*").eq("patient_id", patientId).order("created_at", { ascending: false });
  return (data ?? []) as Consult[];
}

export async function getDrugs(): Promise<Drug[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("drugs").select("*").eq("active", true).order("generic_name").limit(1000);
  return (data ?? []) as Drug[];
}

export async function getIcdFavourites(): Promise<Diagnosis[]> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.from("icd_favourites").select("code, name").order("sort_order").order("code");
  return (data ?? []) as Diagnosis[];
}
