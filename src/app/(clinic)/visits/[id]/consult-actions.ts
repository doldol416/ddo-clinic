"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { COVER_COOKIE, getActingDoctor, listDoctors } from "@/lib/consult/data";
import { isIcdCode, type Diagnosis, type DocKind } from "@/lib/consult/consult";
import { getCurrentProfile } from "@/lib/auth/profile";

type Result = { ok: true; id?: string } | { ok: false; error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NET = "Could not save. Check your internet and try again.";
const clean = (s: unknown, max = 5000) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);

async function visitPatient(visitId: string): Promise<string | null> {
  if (!UUID.test(visitId)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("visits").select("patient_id").eq("id", visitId).maybeSingle();
  return data?.patient_id ?? null;
}

async function actingDoctorId(): Promise<{ id: string } | { error: string }> {
  const acting = await getActingDoctor();
  if (acting.needsPick) return { error: "Choose which doctor you are first (top of the consult)." };
  if (!acting.doctor) return { error: "Set up your doctor details first (Profile → Doctor details)." };
  return { id: acting.doctor.id };
}

// ---------- Consult notes ----------
export type ConsultInput = {
  hpi: string;
  physical_exam: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  diagnoses: Diagnosis[];
  follow_up_date: string;
};

export async function saveConsult(visitId: string, input: ConsultInput): Promise<Result> {
  const patientId = await visitPatient(visitId);
  if (!patientId) return { ok: false, error: "Visit not found." };
  const doc = await actingDoctorId();
  if ("error" in doc) return { ok: false, error: doc.error };
  const diagnoses = (Array.isArray(input.diagnoses) ? input.diagnoses : [])
    .filter((d) => d && isIcdCode(String(d.code)) && typeof d.name === "string")
    .slice(0, 20)
    .map((d) => ({ code: d.code, name: d.name.trim().slice(0, 300) }));
  if (input.follow_up_date && !/^\d{4}-\d{2}-\d{2}$/.test(input.follow_up_date)) return { ok: false, error: "Check the follow-up date." };

  const row = {
    visit_id: visitId,
    patient_id: patientId,
    doctor_id: doc.id,
    hpi: clean(input.hpi),
    physical_exam: clean(input.physical_exam),
    subjective: clean(input.subjective),
    objective: clean(input.objective),
    assessment: clean(input.assessment),
    plan: clean(input.plan),
    diagnoses,
    follow_up_date: input.follow_up_date || null,
  };
  const supabase = await createClient();
  const { data, error } = await supabase.from("consults").upsert(row, { onConflict: "visit_id" }).select("id");
  if (error || !data?.length) return { ok: false, error: error?.code === "42501" ? "Only doctors can write consult notes." : NET };
  revalidatePath(`/visits/${visitId}`);
  revalidatePath(`/patients/${patientId}`);
  return { ok: true, id: data[0].id };
}

// ---------- Patient history ----------
export type HistoryInput = Record<
  "past_medical" | "surgical" | "family" | "social" | "ob_gyn" | "immunizations" | "current_meds",
  string
>;

export async function saveHistory(patientId: string, input: HistoryInput): Promise<Result> {
  if (!UUID.test(patientId)) return { ok: false, error: "Patient not found." };
  const supabase = await createClient();
  const row = {
    patient_id: patientId,
    past_medical: clean(input.past_medical),
    surgical: clean(input.surgical),
    family: clean(input.family),
    social: clean(input.social),
    ob_gyn: clean(input.ob_gyn),
    immunizations: clean(input.immunizations),
    current_meds: clean(input.current_meds),
  };
  const { data, error } = await supabase.from("patient_histories").upsert(row).select("patient_id");
  if (error || !data?.length) return { ok: false, error: NET };
  revalidatePath(`/patients/${patientId}`);
  return { ok: true };
}

// ---------- Documents (Rx, requests, referrals, certificates) ----------
const KINDS: DocKind[] = ["rx", "request", "referral_hospital", "referral_specialist", "certificate"];

export async function saveDoc(visitId: string, kind: DocKind, content: Record<string, unknown>, docId?: string): Promise<Result> {
  if (!KINDS.includes(kind)) return { ok: false, error: "Unknown document." };
  const patientId = await visitPatient(visitId);
  if (!patientId) return { ok: false, error: "Visit not found." };
  const doc = await actingDoctorId();
  if ("error" in doc) return { ok: false, error: doc.error };
  const json = JSON.stringify(content ?? {});
  if (json.length > 50_000) return { ok: false, error: "This document is too long." };
  if (kind === "rx") {
    const items = (content.items as unknown[]) ?? [];
    if (!Array.isArray(items) || items.length === 0) return { ok: false, error: "Add at least one medicine." };
    if (items.some((i) => !(i as { generic?: string }).generic?.trim())) return { ok: false, error: "Every medicine needs a generic name." };
  }
  const supabase = await createClient();
  const { data, error } =
    docId && UUID.test(docId)
      ? await supabase.from("consult_docs").update({ content, doctor_id: doc.id }).eq("id", docId).eq("voided", false).select("id")
      : await supabase.from("consult_docs").insert({ visit_id: visitId, patient_id: patientId, doctor_id: doc.id, kind, content }).select("id");
  if (error || !data?.length) return { ok: false, error: NET };
  revalidatePath(`/visits/${visitId}`);
  revalidatePath(`/patients/${patientId}`);
  return { ok: true, id: data[0].id };
}

export async function voidDoc(docId: string): Promise<Result> {
  if (!UUID.test(docId)) return { ok: false, error: "Document not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("consult_docs").update({ voided: true }).eq("id", docId).select("visit_id, patient_id");
  if (error || !data?.length) return { ok: false, error: NET };
  revalidatePath(`/visits/${data[0].visit_id}`);
  revalidatePath(`/patients/${data[0].patient_id}`);
  return { ok: true };
}

// ---------- Cover-doctor picker (shared guest login) ----------
export async function pickCoverDoctor(doctorId: string): Promise<Result> {
  const profile = await getCurrentProfile();
  if (!profile?.isShared) return { ok: false, error: "Only the guest-doctor login picks a cover doctor." };
  const doctors = await listDoctors();
  if (!doctors.some((d) => d.id === doctorId && d.is_cover && d.active)) return { ok: false, error: "Doctor not found." };
  (await cookies()).set(COVER_COOKIE, doctorId, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 14 });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function switchCoverDoctor(): Promise<void> {
  (await cookies()).delete(COVER_COOKIE);
  revalidatePath("/", "layout");
}

// ---------- Drug list and ICD favourites ----------
export async function addDrug(input: { generic: string; brand: string; strength: string; form: string; sig: string; quantity: string }): Promise<Result> {
  if (!input.generic?.trim()) return { ok: false, error: "Type the generic name." };
  const supabase = await createClient();
  const { error } = await supabase.from("drugs").upsert(
    {
      generic_name: input.generic.trim(),
      brand_name: clean(input.brand, 200),
      strength: clean(input.strength, 100) ?? "",
      form: clean(input.form, 100) ?? "",
      default_sig: clean(input.sig, 500),
      default_quantity: clean(input.quantity, 50),
    },
    { onConflict: "generic_name,strength,form" },
  );
  if (error) return { ok: false, error: NET };
  return { ok: true };
}

export async function addIcdFavourite(d: Diagnosis): Promise<Result> {
  const code = String(d.code ?? "").trim().toUpperCase();
  if (!isIcdCode(code)) return { ok: false, error: "ICD-10 codes look like J06.9 or A09." };
  if (!d.name?.trim()) return { ok: false, error: "Type the diagnosis name." };
  const supabase = await createClient();
  const { error } = await supabase.from("icd_favourites").upsert({ code, name: d.name.trim().slice(0, 300) });
  if (error) return { ok: false, error: NET };
  return { ok: true };
}
